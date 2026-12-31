from __future__ import annotations

import base64
import uuid

from tests.qa_helpers import BrowserCookieSession, create_staff_actor


def _register_browser_owner(client, business_name: str = "Toko Security Test"):
    email = f"sec-{uuid.uuid4().hex[:8]}@example.com"
    password = "StrongPassword123!"
    res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Security Owner",
            "business_name": business_name,
            "email": email,
            "password": password,
        },
    )
    assert res.status_code == 200, res.text
    return res.json(), email, password


def test_sec_01_session_hijacking_jwt_tampering_and_logout_invalidation(client):
    _, email, password = _register_browser_owner(client)
    browser = BrowserCookieSession(email, password)
    try:
        # 1. Cookie HttpOnly terpasang & endpoint /me valid
        me_ok = browser.client.get("/api/v1/auth/me")
        assert me_ok.status_code == 200

        # 2. Tolak token JWT yang dimodifikasi signature-nya
        parts = browser.access_cookie.split(".")
        tampered_jwt = f"{parts[0]}.{parts[1]}.invalidsignature123"
        res_tampered = client.get(
            "/api/v1/auth/me",
            cookies={"smartpos_access_token": tampered_jwt},
        )
        assert res_tampered.status_code == 401

        # 3. Tolak serangan algorithm confusion (alg: none)
        none_header = base64.urlsafe_b64encode(b'{"alg":"none","typ":"JWT"}').rstrip(b"=").decode()
        none_payload = base64.urlsafe_b64encode(b'{"sub":"1"}').rstrip(b"=").decode()
        alg_none_jwt = f"{none_header}.{none_payload}."
        res_alg_none = client.get(
            "/api/v1/auth/me",
            cookies={"smartpos_access_token": alg_none_jwt},
        )
        assert res_alg_none.status_code == 401

        # 4. Logout menghapus cookie sesi sehingga request berikutnya ditolak (401)
        logout_res = browser.client.post(
            "/api/v1/auth/logout",
            headers=browser.csrf_headers(),
        )
        assert logout_res.status_code == 200
        assert browser.client.get("/api/v1/auth/me").status_code == 401
    finally:
        browser.close()


def test_sec_02_sql_injection_payloads_are_parameterized_safely(
    client, owner_factory
):
    session_a, headers_a = owner_factory("Toko SQLi A")
    session_b, headers_b = owner_factory("Toko SQLi B")
    biz_a = session_a["business_id"]
    biz_b = session_b["business_id"]

    # Buat produk rahasia di Toko B untuk memastikan tidak pernah bocor lewat SQLi
    secret_prod = client.post(
        f"/api/v1/businesses/{biz_b}/products/",
        headers=headers_b,
        json={
            "name": "Menu Rahasia Toko B",
            "sku": "SECRET-B",
            "selling_price": "99000.00",
            "cost_price": "50000.00",
            "stock": 5,
        },
    )
    assert secret_prod.status_code == 200

    sqli_payloads = [
        "' OR '1'='1",
        "'; DROP TABLE products; --",
        '" UNION SELECT id, email, password_hash FROM users --',
    ]

    for idx, payload in enumerate(sqli_payloads):
        res = client.post(
            f"/api/v1/businesses/{biz_a}/products/",
            headers=headers_a,
            json={
                "name": f"Kopi {payload}",
                "sku": f"SQLI-{idx}",
                "selling_price": "15000.00",
                "cost_price": "8000.00",
                "stock": 10,
            },
        )
        assert res.status_code == 200, res.text
        assert res.json()["name"] == f"Kopi {payload}"

    # Pastikan tabel products utuh & hanya mengembalikan 3 produk milik Toko A
    list_a = client.get(f"/api/v1/businesses/{biz_a}/products", headers=headers_a)
    assert list_a.status_code == 200
    names_a = [item["name"] for item in list_a.json()]
    assert len(names_a) == 3
    assert "Menu Rahasia Toko B" not in names_a


def test_sec_03_xss_payload_handling_and_malicious_avatar_upload_blocked(client):
    session, email, password = _register_browser_owner(client)
    biz_id = session["business_id"]
    browser = BrowserCookieSession(email, password)
    try:
        # 1. Blokir file SVG berbahaya yang menyamar sebagai image/png
        svg_xss = b'<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'
        res_svg = browser.client.post(
            "/api/v1/auth/me/avatar",
            headers=browser.csrf_headers(),
            files={"file": ("evil.png", svg_xss, "image/png")},
        )
        assert res_svg.status_code == 400

        # 2. Blokir polyglot HTML/JS yang menyamar sebagai image/jpeg
        html_polyglot = b"<html><body><script>alert('xss')</script></body></html>"
        res_html = browser.client.post(
            "/api/v1/auth/me/avatar",
            headers=browser.csrf_headers(),
            files={"file": ("shell.jpg", html_polyglot, "image/jpeg")},
        )
        assert res_html.status_code == 400

        # 3. Input string XSS disimpan apa adanya tanpa korupsi/eksekusi di server
        xss_text = "<script>alert('stored-xss')</script>"
        prod_res = browser.client.post(
            f"/api/v1/businesses/{biz_id}/products/",
            headers=browser.csrf_headers(),
            json={
                "name": xss_text,
                "sku": "XSS-01",
                "selling_price": "12000.00",
                "cost_price": "6000.00",
                "stock": 5,
            },
        )
        assert prod_res.status_code == 200
        assert prod_res.json()["name"] == xss_text
    finally:
        browser.close()


def test_sec_04_csrf_double_submit_cookie_enforcement(client):
    session, email, password = _register_browser_owner(client)
    biz_id = session["business_id"]
    browser = BrowserCookieSession(email, password)
    try:
        # 1. Safe method (GET) tetap diizinkan tanpa header X-CSRF-Token
        get_res = browser.client.get(f"/api/v1/businesses/{biz_id}/products")
        assert get_res.status_code == 200

        payload = {
            "name": "Es Matcha",
            "sku": "MTC-01",
            "selling_price": "20000.00",
            "cost_price": "10000.00",
            "stock": 10,
        }

        # 2. Mutasi POST tanpa X-CSRF-Token wajib ditolak (403)
        no_csrf = browser.client.post(
            f"/api/v1/businesses/{biz_id}/products/",
            json=payload,
        )
        assert no_csrf.status_code == 403

        # 3. Mutasi POST dengan X-CSRF-Token palsu wajib ditolak (403)
        wrong_csrf = browser.client.post(
            f"/api/v1/businesses/{biz_id}/products/",
            headers=browser.csrf_headers(override_token="forged-token-123"),
            json=payload,
        )
        assert wrong_csrf.status_code == 403

        # 4. Mutasi POST dengan pasangan cookie + header CSRF valid berhasil (200)
        valid_csrf = browser.client.post(
            f"/api/v1/businesses/{biz_id}/products/",
            headers=browser.csrf_headers(),
            json=payload,
        )
        assert valid_csrf.status_code == 200
    finally:
        browser.close()


def test_sec_05_idor_anti_enumeration_and_rbac_escalation(client, owner_factory):
    session_a, headers_a = owner_factory("Toko Utama")
    _, headers_b = owner_factory("Toko Sebelah")
    biz_a = session_a["business_id"]

    # 1. Cross-tenant IDOR mengembalikan 404 (mencegah tenant enumeration)
    for method, path in [
        ("get", f"/api/v1/businesses/{biz_a}/products"),
        ("get", f"/api/v1/businesses/{biz_a}/audit/"),
        ("get", f"/api/v1/businesses/{biz_a}/reports/dashboard"),
    ]:
        res = getattr(client, method)(path, headers=headers_b)
        assert res.status_code == 404

    # 2. Privilege escalation: CASHIER tidak boleh akses endpoint MANAGER/OWNER
    _, cashier_headers, _ = create_staff_actor(client, headers_a, biz_a, "CASHIER")
    assert (
        client.post(
            f"/api/v1/businesses/{biz_a}/products/",
            headers=cashier_headers,
            json={
                "name": "Ilegal",
                "selling_price": "10000.00",
                "cost_price": "5000.00",
                "stock": 1,
            },
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/businesses/{biz_a}/reports/dashboard",
            headers=cashier_headers,
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/businesses/{biz_a}/audit/",
            headers=cashier_headers,
        ).status_code
        == 403
    )
