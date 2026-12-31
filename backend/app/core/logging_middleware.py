from __future__ import annotations

from contextvars import ContextVar
from datetime import datetime, timezone
import json
import logging
import re
import time
import uuid

from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware

request_id_ctx: ContextVar[str] = ContextVar("request_id", default="-")

SAFE_REQUEST_ID_PATTERN = re.compile(r"^[A-Za-z0-9._-]{8,64}$")
SENSITIVE_PATTERNS = [
    re.compile(r"(postgresql(?:\+\w+)?://)[^\s\"']+", re.IGNORECASE),
    re.compile(
        r"((?:password|secret|token|authorization|cookie|api_key|ai_api_key)\s*[=:]\s*)([^\s,;\"']+)",
        re.IGNORECASE,
    ),
    re.compile(r"(Bearer\s+)[A-Za-z0-9._-]+", re.IGNORECASE),
]

access_logger = logging.getLogger("smartpos.access")
if not access_logger.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(message)s"))
    access_logger.addHandler(handler)
    access_logger.setLevel(logging.INFO)
    access_logger.propagate = False


def get_request_id() -> str:
    return request_id_ctx.get()


def sanitize_log_text(value: str) -> str:
    sanitized = value.replace("\r", " ").replace("\n", " ")
    for pattern in SENSITIVE_PATTERNS:
        sanitized = pattern.sub(r"\1[REDACTED]", sanitized)
    return sanitized


def _resolve_request_id(raw_header: str | None) -> str:
    if raw_header:
        candidate = raw_header.strip()
        if SAFE_REQUEST_ID_PATTERN.match(candidate):
            return candidate
    return uuid.uuid4().hex


class RequestContextMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        req_id = _resolve_request_id(request.headers.get("X-Request-ID"))
        token = request_id_ctx.set(req_id)
        request.state.request_id = req_id
        start = time.perf_counter()

        try:
            response = await call_next(request)
        except Exception:
            duration_ms = round((time.perf_counter() - start) * 1000, 2)
            self._emit_access_log(request, 500, duration_ms, req_id)
            request_id_ctx.reset(token)
            raise

        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        response.headers["X-Request-ID"] = req_id
        self._emit_access_log(request, response.status_code, duration_ms, req_id)
        request_id_ctx.reset(token)
        return response

    @staticmethod
    def _emit_access_log(
        request: Request, status_code: int, duration_ms: float, req_id: str
    ) -> None:
        client_host = request.client.host if request.client else "unknown"
        entry = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": "ERROR" if status_code >= 500 else "INFO",
            "request_id": req_id,
            "method": request.method,
            "path": sanitize_log_text(request.url.path),
            "status_code": status_code,
            "duration_ms": duration_ms,
            "client_ip": client_host,
        }
        access_logger.info(json.dumps(entry, ensure_ascii=False))
