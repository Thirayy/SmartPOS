from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.core.database import get_db
from app.main import app


def test_health_endpoint_ok(client: TestClient):
    response = client.get("/api/v1/health")
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["database"] == "connected"
    assert "timestamp" in payload


def test_health_endpoint_degraded_when_db_fails(client: TestClient):
    class BrokenSession:
        def execute(self, *_args, **_kwargs):
            raise OperationalError(
                "SELECT 1",
                {},
                Exception("postgresql://secret_user:secret_pass@db:5432/prod"),
            )

    def override_broken_db():
        yield BrokenSession()

    app.dependency_overrides[get_db] = override_broken_db
    try:
        response = client.get("/api/v1/health")
    finally:
        app.dependency_overrides.pop(get_db, None)

    assert response.status_code == 503
    payload = response.json()
    assert payload["status"] == "degraded"
    assert payload["database"] == "disconnected"
    assert "secret_pass" not in response.text
    assert "postgresql://" not in response.text


def test_global_exception_handlers_sanitize_errors():
    route_paths = {route.path for route in app.routes}
    if "/api/v1/_test-db-error" not in route_paths:
        @app.get("/api/v1/_test-db-error")
        def trigger_db_error():
            raise OperationalError("SELECT 1", {}, Exception("password=supersecret"))

    if "/api/v1/_test-unhandled-error" not in route_paths:
        @app.get("/api/v1/_test-unhandled-error")
        def trigger_unhandled_error():
            raise RuntimeError("INTERNAL_STACK_SECRET_XYZ")

    with TestClient(app, raise_server_exceptions=False) as safe_client:
        db_res = safe_client.get("/api/v1/_test-db-error")
        assert db_res.status_code == 503
        assert "supersecret" not in db_res.text
        db_payload = db_res.json()
        assert "detail" in db_payload
        assert db_payload["request_id"] == db_res.headers.get("X-Request-ID")

        err_res = safe_client.get("/api/v1/_test-unhandled-error")
        assert err_res.status_code == 500
        assert "INTERNAL_STACK_SECRET_XYZ" not in err_res.text
        err_payload = err_res.json()
        assert err_payload["detail"] == "Terjadi kesalahan internal pada server."
        assert err_payload["request_id"] == err_res.headers.get("X-Request-ID")
