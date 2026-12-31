from __future__ import annotations

from datetime import datetime, timezone
import logging

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.logging_middleware import get_request_id

logger = logging.getLogger("smartpos.health")

router = APIRouter(tags=["System"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    timestamp = datetime.now(timezone.utc).isoformat()
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:
        logger.error(
            "[req=%s] Health check database gagal: %s",
            get_request_id(),
            exc.__class__.__name__,
        )
        return JSONResponse(
            status_code=503,
            content={
                "status": "degraded",
                "service": settings.PROJECT_NAME,
                "version": "2.0.0",
                "database": "disconnected",
                "timestamp": timestamp,
            },
        )

    return {
        "status": "ok",
        "service": settings.PROJECT_NAME,
        "version": "2.0.0",
        "database": "connected",
        "timestamp": timestamp,
    }


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(SQLAlchemyError)
    async def handle_sqlalchemy_error(request: Request, exc: SQLAlchemyError):
        req_id = getattr(request.state, "request_id", get_request_id())
        logger.error(
            "[req=%s] Database error pada %s %s: %s",
            req_id,
            request.method,
            request.url.path,
            exc.__class__.__name__,
        )
        return JSONResponse(
            status_code=503,
            headers={"X-Request-ID": req_id},
            content={
                "detail": "Layanan database sedang mengalami gangguan. Silakan coba beberapa saat lagi.",
                "request_id": req_id,
            },
        )

    @app.exception_handler(Exception)
    async def handle_unhandled_error(request: Request, exc: Exception):
        req_id = getattr(request.state, "request_id", get_request_id())
        logger.exception(
            "[req=%s] Unhandled server error pada %s %s: %s",
            req_id,
            request.method,
            request.url.path,
            exc.__class__.__name__,
        )
        return JSONResponse(
            status_code=500,
            headers={"X-Request-ID": req_id},
            content={
                "detail": "Terjadi kesalahan internal pada server.",
                "request_id": req_id,
            },
        )
