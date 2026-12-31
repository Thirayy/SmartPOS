from __future__ import annotations

from fastapi.testclient import TestClient


def test_login_rate_limit_blocks_excessive_attempts(client: TestClient):
    for _ in range(10):
        res = client.post(
            "/api/v1/auth/login",
            json={"email": "bruteforce@example.com", "password": "WrongPassword123!"},
        )
        assert res.status_code == 401

    blocked = client.post(
        "/api/v1/auth/login",
        json={"email": "bruteforce@example.com", "password": "WrongPassword123!"},
    )
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers
    assert "Terlalu banyak permintaan" in blocked.json()["detail"]


def test_register_rate_limit_blocks_burst_registrations(client: TestClient):
    for idx in range(5):
        res = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": f"Burst Owner {idx}",
                "business_name": f"Toko Burst {idx}",
                "email": f"burst-{idx}@example.com",
                "password": "TestPassword123!",
            },
        )
        assert res.status_code == 200, res.text

    blocked = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Burst Owner 6",
            "business_name": "Toko Burst 6",
            "email": "burst-6@example.com",
            "password": "TestPassword123!",
        },
    )
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) >= 1


def test_ai_endpoint_rate_limit_protects_quota(client: TestClient, owner_factory):
    session, headers = owner_factory("Kafe Rate Limit")
    business_id = session["business_id"]

    for _ in range(15):
        res = client.post(
            f"/api/v1/businesses/{business_id}/ai/chat",
            headers=headers,
            json={"message": "Cek ringkasan penjualan hari ini"},
        )
        assert res.status_code != 429

    blocked = client.post(
        f"/api/v1/businesses/{business_id}/ai/chat",
        headers=headers,
        json={"message": "Cek lagi"},
    )
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers
