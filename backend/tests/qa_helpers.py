from __future__ import annotations

import uuid
from decimal import Decimal
from itertools import count
from fastapi.testclient import TestClient

from app.auth.dependencies import ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME
from app.main import app

_staff_counter = count(1)


def assert_decimal_eq(actual: object, expected: str | Decimal | int | float) -> None:
    assert Decimal(str(actual)) == Decimal(str(expected)), (
        f"Decimal mismatch: actual={actual!r}, expected={expected!r}"
    )


def create_staff_actor(
    client: TestClient,
    owner_headers: dict[str, str],
    business_id: int,
    role: str,
    full_name: str | None = None,
    password: str = "StaffPass123!",
) -> tuple[dict, dict[str, str], dict]:
    """Create a MANAGER or CASHIER member and return (login_session, bearer_headers, member_record)."""
    idx = next(_staff_counter)
    email = f"{role.lower()}{idx}-{uuid.uuid4().hex[:6]}@example.com"
    name = full_name or f"{role.title()} Tester {idx}"

    create_res = client.post(
        f"/api/v1/businesses/{business_id}/members/",
        headers=owner_headers,
        json={
            "email": email,
            "full_name": name,
            "password": password,
            "role": role,
        },
    )
    assert create_res.status_code == 200, create_res.text
    member = create_res.json()

    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login_res.status_code == 200, login_res.text
    session = login_res.json()
    headers = {"Authorization": f"Bearer {session['access_token']}"}
    return session, headers, member


class BrowserCookieSession:
    """Simulates a real HTTPS browser session using HttpOnly cookie + X-CSRF-Token header."""

    def __init__(self, email: str, password: str) -> None:
        self.client = TestClient(app, base_url="https://testserver")
        res = self.client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": password},
        )
        assert res.status_code == 200, res.text
        self.session = res.json()
        self.access_cookie = res.cookies.get(ACCESS_COOKIE_NAME)
        self.csrf_token = res.cookies.get(CSRF_COOKIE_NAME)
        assert self.access_cookie, "Missing HttpOnly access cookie"
        assert self.csrf_token, "Missing CSRF cookie"

    def csrf_headers(self, override_token: str | None = None) -> dict[str, str]:
        token = self.csrf_token if override_token is None else override_token
        return {"X-CSRF-Token": token}

    def close(self) -> None:
        self.client.close()
