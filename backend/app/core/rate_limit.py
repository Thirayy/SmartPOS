from __future__ import annotations

from collections import deque
import math
import re
import threading
import time

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

AI_ENDPOINT_PATTERN = re.compile(r"^/api/v1/businesses/\d+/ai/(?:chat|analyze)/?$")

RATE_LIMIT_RULES: dict[str, tuple[int, int]] = {
    "auth_login": (10, 60),
    "auth_register": (5, 60),
    "ai_endpoint": (15, 60),
}


class SlidingWindowRateLimiter:
    def __init__(self) -> None:
        self._buckets: dict[tuple[str, str], deque[float]] = {}
        self._lock = threading.Lock()

    def check(self, bucket: str, key: str, limit: int, window_seconds: int) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_seconds
        bucket_key = (bucket, key)

        with self._lock:
            timestamps = self._buckets.get(bucket_key)
            if timestamps is None:
                timestamps = deque()
                self._buckets[bucket_key] = timestamps

            while timestamps and timestamps[0] <= cutoff:
                timestamps.popleft()

            if len(timestamps) >= limit:
                retry_after = max(1, math.ceil(window_seconds - (now - timestamps[0])))
                return False, retry_after

            timestamps.append(now)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


rate_limiter = SlidingWindowRateLimiter()


def reset_rate_limits() -> None:
    rate_limiter.reset()


def _resolve_bucket(method: str, path: str) -> str | None:
    if method.upper() != "POST":
        return None
    normalized = path.rstrip("/")
    if normalized == "/api/v1/auth/login":
        return "auth_login"
    if normalized == "/api/v1/auth/register":
        return "auth_register"
    if AI_ENDPOINT_PATTERN.match(path):
        return "ai_endpoint"
    return None


def _get_client_ip(request: Request) -> str:
    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        first_ip = forwarded_for.split(",")[0].strip()
        if first_ip:
            return first_ip
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        bucket = _resolve_bucket(request.method, request.url.path)
        if bucket is not None:
            limit, window_seconds = RATE_LIMIT_RULES[bucket]
            client_ip = _get_client_ip(request)
            allowed, retry_after = rate_limiter.check(
                bucket=bucket,
                key=client_ip,
                limit=limit,
                window_seconds=window_seconds,
            )
            if not allowed:
                return JSONResponse(
                    status_code=429,
                    headers={"Retry-After": str(retry_after)},
                    content={
                        "detail": (
                            f"Terlalu banyak permintaan. Silakan coba lagi dalam {retry_after} detik."
                        ),
                        "retry_after_seconds": retry_after,
                    },
                )

        return await call_next(request)
