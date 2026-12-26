from __future__ import annotations

import uuid
from tests.qa_helpers import BrowserCookieSession


def test_qa_auth_01_registration_and_login_lifecycle(client):
    email = f"qa-owner-{uuid.uuid4().hex[:8]}@example.com"
    password = "StrongOwnerPass123!"

    # 1. Registrasi owner baru
    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Budi Santoso",
            "business_name": "Kopi Nusantara QA",
            "email": email,
            "password": password,
        },
    )
    assert reg_res.status_code == 200, reg_res.text
    reg_data = reg_res.json()
    assert reg_data["role"] == "OWNER"
    assert reg_data["full_name"] == "Budi Santoso"
    assert isinstance(reg_data["business_id"], int)
    assert reg_data["access_token"]

    # 2. Duplikat email ditolak
    dup_res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Budi Duplikat",
            "business_name": "Toko Lain",
            "email": email,
            "password": password,
        },
    )
    assert dup_res.status_code == 400

    # 3. Password terlalu pendek ditolak validasi Pydantic
    weak_res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Weak Pass",
            "business_name": "Toko Weak",
            "email": f"weak-{uuid.uuid4().hex[:6]}@example.com",
            "password": "123",
        },
    )
    assert weak_res.status_code == 422

    # 4. Login gagal dengan sandi salah & email tidak terdaftar
    bad_pass = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "WrongPassword999!"},
    )
    assert bad_pass.status_code == 401

    bad_email = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": password},
    )
    assert bad_email.status_code == 401

    # 5. Login valid mengembalikan business_id dan role
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login_res.status_code == 200
    login_data = login_res.json()
    assert login_data["business_id"] == reg_data["business_id"]
    assert login_data["role"] == "OWNER"


def test_qa_auth_02_cookie_session_and_csrf_protection(client):
    email = f"qa-csrf-{uuid.uuid4().hex[:8]}@example.com"
    password = "CsrfGuardPass123!"
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Siti CSRF",
            "business_name": "Toko Aman CSRF",
            "email": email,
            "password": password,
        },
    )
    assert reg.status_code == 200, reg.text

    browser = BrowserCookieSession(email=email, password=password)
    try:
        # GET aman berjalan dengan cookie tanpa X-CSRF-Token
        me_res = browser.client.get("/api/v1/auth/me")
        assert me_res.status_code == 200
        assert me_res.json()["email"] == email

        # Mutasi PATCH tanpa header X-CSRF-Token wajib ditolak (403)
        no_csrf = browser.client.patch(
            "/api/v1/auth/me",
            json={"email": email, "full_name": "Tanpa CSRF"},
        )
        assert no_csrf.status_code == 403

        # Mutasi PATCH dengan X-CSRF-Token palsu wajib ditolak (403)
        bad_csrf = browser.client.patch(
            "/api/v1/auth/me",
            headers=browser.csrf_headers("forged-invalid-csrf-token"),
            json={"email": email, "full_name": "CSRF Palsu"},
        )
        assert bad_csrf.status_code == 403

        # Mutasi PATCH dengan X-CSRF-Token valid berhasil (200)
        ok_csrf = browser.client.patch(
            "/api/v1/auth/me",
            headers=browser.csrf_headers(),
            json={"email": email, "full_name": "Siti Terverifikasi"},
        )
        assert ok_csrf.status_code == 200, ok_csrf.text
        assert ok_csrf.json()["full_name"] == "Siti Terverifikasi"

        # Logout menghapus cookie sesi
        logout_res = browser.client.post(
            "/api/v1/auth/logout",
            headers=browser.csrf_headers(),
        )
        assert logout_res.status_code == 200

        after_logout = browser.client.get("/api/v1/auth/me")
        assert after_logout.status_code == 401
    finally:
        browser.close()


def test_qa_auth_03_profile_password_rotation_and_avatar_security(client, owner_factory):
    _, headers_other = owner_factory()
    other_email = client.get("/api/v1/auth/me", headers=headers_other).json()["email"]

    email = f"qa-prof-{uuid.uuid4().hex[:8]}@example.com"
    old_pass = "OldSecretPass123!"
    new_pass = "NewSecretPass456!"
    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Andi Profil",
            "business_name": "Warung Andi",
            "email": email,
            "password": old_pass,
        },
    )
    assert reg_res.status_code == 200, reg_res.text
    reg = reg_res.json()
    headers = {"Authorization": f"Bearer {reg['access_token']}"}

    # Gagal ganti email ke email milik user lain
    collision = client.patch(
        "/api/v1/auth/me",
        headers=headers,
        json={"email": other_email, "full_name": "Andi Profil"},
    )
    assert collision.status_code == 400

    # Gagal ganti password jika current_password salah
    wrong_curr = client.patch(
        "/api/v1/auth/password",
        headers=headers,
        json={"current_password": "WrongOldPassword!", "new_password": new_pass},
    )
    assert wrong_curr.status_code == 400

    # Gagal ganti password jika new_password < 8 karakter
    short_new = client.patch(
        "/api/v1/auth/password",
        headers=headers,
        json={"current_password": old_pass, "new_password": "short"},
    )
    assert short_new.status_code == 400

    # Berhasil ganti password
    ok_pass = client.patch(
        "/api/v1/auth/password",
        headers=headers,
        json={"current_password": old_pass, "new_password": new_pass},
    )
    assert ok_pass.status_code == 200

    # Password lama ditolak, password baru diterima
    assert client.post("/api/v1/auth/login", json={"email": email, "password": old_pass}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": email, "password": new_pass}).status_code == 200

    # Upload avatar: tolak MIME bukan gambar (415)
    bad_mime = client.post(
        "/api/v1/auth/me/avatar",
        headers=headers,
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )
    assert bad_mime.status_code == 415

    # Upload avatar: tolak file spoofed dengan magic bytes palsu (400)
    spoofed_png = client.post(
        "/api/v1/auth/me/avatar",
        headers=headers,
        files={"file": ("fake.png", b"NOT_A_REAL_PNG_HEADER", "image/png")},
    )
    assert spoofed_png.status_code == 400

    # Upload avatar: tolak ukuran > 2MB (413)
    oversized_png = b"\x89PNG\r\n\x1a\n" + (b"\x00" * (2 * 1024 * 1024 + 10))
    too_big = client.post(
        "/api/v1/auth/me/avatar",
        headers=headers,
        files={"file": ("huge.png", oversized_png, "image/png")},
    )
    assert too_big.status_code == 413

    # Upload avatar: terima PNG valid (200)
    valid_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    ok_avatar = client.post(
        "/api/v1/auth/me/avatar",
        headers=headers,
        files={"file": ("avatar.png", valid_png, "image/png")},
    )
    assert ok_avatar.status_code == 200
    assert ok_avatar.json()["profile_image_url"].startswith("data:image/png;base64,")
