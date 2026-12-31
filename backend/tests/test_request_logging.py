from __future__ import annotations

import json
import logging

from fastapi.testclient import TestClient

from app.core.logging_middleware import access_logger, sanitize_log_text


class ListLogHandler(logging.Handler):
    def __init__(self) -> None:
        super().__init__()
        self.messages: list[str] = []

    def emit(self, record: logging.LogRecord) -> None:
        self.messages.append(self.format(record))


def test_request_id_generated_and_logged_structurally(client: TestClient):
    handler = ListLogHandler()
    access_logger.addHandler(handler)
    try:
        response = client.get("/api/v1/health?token=secret_query_token_123")
    finally:
        access_logger.removeHandler(handler)

    assert response.status_code == 200
    req_id = response.headers.get("X-Request-ID")
    assert req_id is not None and len(req_id) >= 8

    assert len(handler.messages) >= 1
    log_entry = json.loads(handler.messages[-1])
    assert log_entry["request_id"] == req_id
    assert log_entry["method"] == "GET"
    assert log_entry["path"] == "/api/v1/health"
    assert log_entry["status_code"] == 200
    assert isinstance(log_entry["duration_ms"], (int, float))
    assert "secret_query_token_123" not in handler.messages[-1]


def test_request_id_propagates_valid_and_rejects_malicious_header(client: TestClient):
    valid_res = client.get("/api/v1/health", headers={"X-Request-ID": "pos-kasir-01"})
    assert valid_res.headers.get("X-Request-ID") == "pos-kasir-01"

    bad_header = "evil-id\n{\"level\":\"FAKE\"}"
    bad_res = client.get("/api/v1/health", headers={"X-Request-ID": bad_header})
    returned_id = bad_res.headers.get("X-Request-ID", "")
    assert returned_id != bad_header
    assert "\n" not in returned_id
    assert len(returned_id) == 32


def test_sanitize_log_text_redacts_secrets():
    raw = (
        "Failed connecting to postgresql://postgres:rahasia123@localhost:5432/smartpos "
        "with token=abc.def.ghi and Bearer supersecretjwt"
    )
    cleaned = sanitize_log_text(raw)
    assert "rahasia123" not in cleaned
    assert "abc.def.ghi" not in cleaned
    assert "supersecretjwt" not in cleaned
    assert "[REDACTED]" in cleaned
