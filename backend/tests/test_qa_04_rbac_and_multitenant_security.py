from __future__ import annotations

from datetime import date
from tests.qa_helpers import create_staff_actor


def test_qa_security_01_full_rbac_matrix_across_roles(
    client, owner_factory, product_factory, checkout
):
    session, owner_headers = owner_factory()
    business_id = session["business_id"]

    _, manager_headers, _ = create_staff_actor(
        client, owner_headers, business_id, role="MANAGER", full_name="Manajer Toko"
    )
    _, cashier_headers, cashier_member = create_staff_actor(
        client, owner_headers, business_id, role="CASHIER", full_name="Kasir Toko"
    )

    product = product_factory(
        owner_headers,
        business_id,
        name="Americano",
        selling_price="18000.00",
        cost_price="6000.00",
        stock=30,
    )

    # Buat 1 transaksi sebagai baseline untuk uji akses retur/cancel
    sale = checkout(
        owner_headers,
        business_id,
        {
            "payment_method": "CASH",
            "amount_received": "36000.00",
            "items": [{"product_id": product["id"], "quantity": 2}],
        },
    ).json()
    sale_item_id = sale["items"][0]["id"]

    # 1. Pengaturan Profil & Pajak Toko (PATCH /businesses/{id}) -> HANYA OWNER
    biz_payload = {
        "name": "Toko RBAC",
        "category": "Kafe",
        "location": "Bandung",
        "tax_enabled": True,
        "tax_name": "PB1",
        "tax_rate": "10.00",
    }
    assert client.patch(f"/api/v1/businesses/{business_id}", headers=cashier_headers, json=biz_payload).status_code == 403
    assert client.patch(f"/api/v1/businesses/{business_id}", headers=manager_headers, json=biz_payload).status_code == 403
    assert client.patch(f"/api/v1/businesses/{business_id}", headers=owner_headers, json=biz_payload).status_code == 200

    # 2. Manajemen Anggota Tim -> POST/PATCH/DELETE HANYA OWNER; GET OWNER & MANAGER
    assert client.get(f"/api/v1/businesses/{business_id}/members/", headers=cashier_headers).status_code == 403
    assert client.get(f"/api/v1/businesses/{business_id}/members/", headers=manager_headers).status_code == 200
    assert (
        client.post(
            f"/api/v1/businesses/{business_id}/members/",
            headers=manager_headers,
            json={
                "email": "ilegal@example.com",
                "full_name": "Ilegal",
                "password": "Password123!",
                "role": "CASHIER",
            },
        ).status_code
        == 403
    )

    # 3. Produk & Penyesuaian Stok -> OWNER & MANAGER boleh, CASHIER dilarang
    assert (
        client.post(
            f"/api/v1/businesses/{business_id}/products/",
            headers=cashier_headers,
            json={
                "name": "Produk Ilegal",
                "selling_price": "10000.00",
                "cost_price": "5000.00",
                "stock": 5,
            },
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/businesses/{business_id}/products/{product['id']}/adjust",
            headers=cashier_headers,
            json={"movement_type": "STOCK_IN", "quantity": 5},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/businesses/{business_id}/products/{product['id']}/adjust",
            headers=manager_headers,
            json={"movement_type": "STOCK_IN", "quantity": 5, "reason": "Restok manager"},
        ).status_code
        == 200
    )

    # 4. Pengeluaran -> OWNER & MANAGER boleh, CASHIER dilarang
    exp_payload = {
        "category": "UTILITIES",
        "amount": "25000.00",
        "date": date.today().isoformat(),
        "description": "Token listrik",
    }
    assert client.post(f"/api/v1/businesses/{business_id}/expenses/", headers=cashier_headers, json=exp_payload).status_code == 403
    assert client.post(f"/api/v1/businesses/{business_id}/expenses/", headers=manager_headers, json=exp_payload).status_code == 200

    # 5. Dashboard Keuangan, Ekspor CSV & Audit Log -> OWNER & MANAGER boleh, CASHIER dilarang
    assert client.get(f"/api/v1/businesses/{business_id}/reports/dashboard", headers=cashier_headers).status_code == 403
    assert client.get(f"/api/v1/businesses/{business_id}/reports/export/sales.csv", headers=cashier_headers).status_code == 403
    assert client.get(f"/api/v1/businesses/{business_id}/audit/", headers=cashier_headers).status_code == 403

    assert client.get(f"/api/v1/businesses/{business_id}/reports/dashboard", headers=manager_headers).status_code == 200
    assert client.get(f"/api/v1/businesses/{business_id}/reports/export/sales.csv", headers=manager_headers).status_code == 200
    assert client.get(f"/api/v1/businesses/{business_id}/audit/", headers=manager_headers).status_code == 200

    # 6. Retur Sebagian & Pembatalan -> CASHIER dilarang, MANAGER & OWNER diizinkan
    assert (
        client.post(
            f"/api/v1/businesses/{business_id}/sales/{sale['id']}/partial-return",
            headers=cashier_headers,
            json={
                "reason": "Kasir coba retur",
                "items": [{"sale_item_id": sale_item_id, "quantity": 1}],
            },
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/businesses/{business_id}/sales/{sale['id']}/partial-return",
            headers=manager_headers,
            json={
                "reason": "Manager setujui retur",
                "items": [{"sale_item_id": sale_item_id, "quantity": 1}],
            },
        ).status_code
        == 200
    )

    # 7. Perlindungan Owner Utama & Deaktivasi Anggota
    members = client.get(f"/api/v1/businesses/{business_id}/members/", headers=owner_headers).json()
    owner_member = next(m for m in members if m["user_id"] == session["user_id"])
    assert (
        client.delete(
            f"/api/v1/businesses/{business_id}/members/{owner_member['id']}",
            headers=owner_headers,
        ).status_code
        == 400
    )

    # Nonaktifkan kasir -> akses ke bisnis langsung dicabut (404 Not Found agar eksistensi tenant tidak bocor)
    deact = client.delete(
        f"/api/v1/businesses/{business_id}/members/{cashier_member['id']}",
        headers=owner_headers,
    )
    assert deact.status_code == 200
    assert client.get(f"/api/v1/businesses/{business_id}/products/", headers=cashier_headers).status_code == 404


def test_qa_security_02_strict_cross_tenant_idor_isolation(
    client, owner_factory, product_factory, checkout
):
    session_a, headers_a = owner_factory("Tenant A")
    biz_a = session_a["business_id"]

    _, headers_b = owner_factory("Tenant B")

    prod_a = product_factory(
        headers_a,
        biz_a,
        name="Menu Rahasia A",
        selling_price="25000.00",
        cost_price="10000.00",
        stock=20,
    )
    sale_a = checkout(
        headers_a,
        biz_a,
        {
            "payment_method": "CASH",
            "amount_received": "25000.00",
            "items": [{"product_id": prod_a["id"], "quantity": 1}],
        },
    ).json()

    # Owner B mencoba mengakses semua endpoint milik Bisnis A -> wajib ditolak (403/404)
    forbidden_requests = [
        ("GET", f"/api/v1/businesses/{biz_a}", None),
        ("GET", f"/api/v1/businesses/{biz_a}/products/", None),
        ("PATCH", f"/api/v1/businesses/{biz_a}/products/{prod_a['id']}", {"selling_price": "1.00"}),
        ("GET", f"/api/v1/businesses/{biz_a}/sales/", None),
        ("GET", f"/api/v1/businesses/{biz_a}/sales/{sale_a['id']}", None),
        ("POST", f"/api/v1/businesses/{biz_a}/sales/{sale_a['id']}/cancel", {"reason": "Hack tenant"}),
        ("GET", f"/api/v1/businesses/{biz_a}/expenses/", None),
        ("GET", f"/api/v1/businesses/{biz_a}/shifts/", None),
        ("GET", f"/api/v1/businesses/{biz_a}/members/", None),
        ("GET", f"/api/v1/businesses/{biz_a}/audit/", None),
        ("GET", f"/api/v1/businesses/{biz_a}/reports/dashboard", None),
        ("GET", f"/api/v1/businesses/{biz_a}/reports/export/sales.csv", None),
    ]

    for method, url, payload in forbidden_requests:
        res = client.request(method, url, headers=headers_b, json=payload)
        assert res.status_code in {403, 404}, f"IDOR leak on {method} {url}: {res.status_code}"
