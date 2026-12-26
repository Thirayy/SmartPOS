from __future__ import annotations

from datetime import date, timedelta
from tests.qa_helpers import assert_decimal_eq


def test_qa_catalog_01_product_crud_options_and_soft_delete(
    client, owner_factory, product_factory, checkout
):
    session, headers = owner_factory()
    business_id = session["business_id"]

    # 1. Buat produk dengan SKU dan stok awal
    product = product_factory(
        headers,
        business_id,
        name="Matcha Oat Latte",
        sku="MTC-001",
        selling_price="25000.00",
        cost_price="11000.00",
        stock=15,
        low_stock_threshold=4,
    )
    assert product["name"] == "Matcha Oat Latte"
    assert product["sku"] == "MTC-001"
    assert product["stock"] == 15
    assert product["is_active"] is True

    # 2. Update harga jual & batas stok menipis
    patch_res = client.patch(
        f"/api/v1/businesses/{business_id}/products/{product['id']}",
        headers=headers,
        json={"selling_price": "27000.00", "low_stock_threshold": 5},
    )
    assert patch_res.status_code == 200
    assert_decimal_eq(patch_res.json()["selling_price"], "27000.00")
    assert patch_res.json()["low_stock_threshold"] == 5

    # 3. Konfigurasi grup opsi & validasi max_selections
    opt_res = client.put(
        f"/api/v1/businesses/{business_id}/products/{product['id']}/options/",
        headers=headers,
        json={
            "groups": [
                {
                    "name": "Level Gula",
                    "is_required": True,
                    "min_selections": 1,
                    "max_selections": 1,
                    "items": [
                        {"name": "Normal Sugar", "price_delta": "0.00"},
                        {"name": "Less Sugar", "price_delta": "0.00"},
                    ],
                }
            ]
        },
    )
    assert opt_res.status_code == 200
    opt_ids = [item["id"] for item in opt_res.json()[0]["items"]]

    # Memilih 2 opsi saat max_selections=1 wajib ditolak
    too_many_opts = checkout(
        headers,
        business_id,
        {
            "payment_method": "CASH",
            "amount_received": "30000.00",
            "items": [
                {
                    "product_id": product["id"],
                    "quantity": 1,
                    "option_item_ids": opt_ids,
                }
            ],
        },
    )
    assert too_many_opts.status_code == 400

    # 4. Nonaktifkan produk (DELETE) -> tidak bisa dijual lagi di POS
    del_res = client.delete(
        f"/api/v1/businesses/{business_id}/products/{product['id']}",
        headers=headers,
    )
    assert del_res.status_code == 200

    sell_inactive = checkout(
        headers,
        business_id,
        {
            "payment_method": "CASH",
            "amount_received": "30000.00",
            "items": [
                {
                    "product_id": product["id"],
                    "quantity": 1,
                    "option_item_ids": [opt_ids[0]],
                }
            ],
        },
    )
    assert sell_inactive.status_code == 400


def test_qa_inventory_01_stock_adjustments_and_guardrails(
    client, owner_factory, product_factory
):
    session, headers = owner_factory()
    business_id = session["business_id"]

    product = product_factory(
        headers,
        business_id,
        name="Biji Kopi House Blend 1kg",
        sku="BEAN-01",
        selling_price="120000.00",
        cost_price="75000.00",
        stock=10,
    )

    # 1. STOCK_IN +15 -> stok menjadi 25
    in_res = client.post(
        f"/api/v1/businesses/{business_id}/products/{product['id']}/adjust",
        headers=headers,
        json={"movement_type": "STOCK_IN", "quantity": 15, "reason": "Restok supplier pagi"},
    )
    assert in_res.status_code == 200
    assert in_res.json()["stock"] == 25

    # 2. STOCK_OUT -5 -> stok menjadi 20
    out_res = client.post(
        f"/api/v1/businesses/{business_id}/products/{product['id']}/adjust",
        headers=headers,
        json={"movement_type": "STOCK_OUT", "quantity": 5, "reason": "Kemasan rusak"},
    )
    assert out_res.status_code == 200
    assert out_res.json()["stock"] == 20

    # 3. STOCK_OUT melebihi sisa stok (25 > 20) wajib ditolak
    over_out = client.post(
        f"/api/v1/businesses/{business_id}/products/{product['id']}/adjust",
        headers=headers,
        json={"movement_type": "STOCK_OUT", "quantity": 25, "reason": "Over deduct"},
    )
    assert over_out.status_code == 400

    # 4. ADJUSTMENT selisih opname fisik -2 -> stok menjadi 18
    adj_res = client.post(
        f"/api/v1/businesses/{business_id}/products/{product['id']}/adjust",
        headers=headers,
        json={"movement_type": "ADJUSTMENT", "quantity": 2, "reason": "Selisih stock opname mingguan"},
    )
    assert adj_res.status_code == 200
    assert adj_res.json()["stock"] == 18

    # 5. ADJUSTMENT melebihi sisa stok (20 > 18) juga wajib ditolak
    over_adj = client.post(
        f"/api/v1/businesses/{business_id}/products/{product['id']}/adjust",
        headers=headers,
        json={"movement_type": "ADJUSTMENT", "quantity": 20, "reason": "Over adjust"},
    )
    assert over_adj.status_code == 400


def test_qa_expenses_01_crud_categories_and_date_filters(client, owner_factory):
    session, headers = owner_factory()
    business_id = session["business_id"]
    today = date.today()
    yesterday = today - timedelta(days=1)

    # 1. Buat pengeluaran valid untuk berbagai kategori
    exp_yesterday = client.post(
        f"/api/v1/businesses/{business_id}/expenses/",
        headers=headers,
        json={
            "category": "RENT",
            "amount": "500000.00",
            "date": yesterday.isoformat(),
            "description": "Sewa booth harian",
        },
    )
    assert exp_yesterday.status_code == 200, exp_yesterday.text

    exp_today = client.post(
        f"/api/v1/businesses/{business_id}/expenses/",
        headers=headers,
        json={
            "category": "SUPPLIES",
            "amount": "45000.00",
            "date": today.isoformat(),
            "description": "Es batu kristal & cup",
        },
    )
    assert exp_today.status_code == 200, exp_today.text
    exp_today_id = exp_today.json()["id"]

    # 2. Tolak kategori ilegal & nominal <= 0
    bad_cat = client.post(
        f"/api/v1/businesses/{business_id}/expenses/",
        headers=headers,
        json={
            "category": "INVALID_CAT",
            "amount": "10000.00",
            "date": today.isoformat(),
            "description": "Test kategori salah",
        },
    )
    assert bad_cat.status_code == 422

    bad_amt = client.post(
        f"/api/v1/businesses/{business_id}/expenses/",
        headers=headers,
        json={
            "category": "OTHER",
            "amount": "0.00",
            "date": today.isoformat(),
            "description": "Test nol",
        },
    )
    assert bad_amt.status_code == 422

    # 3. Filter tanggal hari ini saja -> hanya mengembalikan 1 item
    filtered = client.get(
        f"/api/v1/businesses/{business_id}/expenses/",
        headers=headers,
        params={"start_date": today.isoformat(), "end_date": today.isoformat()},
    )
    assert filtered.status_code == 200
    assert len(filtered.json()) == 1
    assert filtered.json()[0]["id"] == exp_today_id

    # 4. Update & Hapus pengeluaran
    upd = client.patch(
        f"/api/v1/businesses/{business_id}/expenses/{exp_today_id}",
        headers=headers,
        json={"amount": "55000.00", "description": "Es batu kristal, cup & sedotan"},
    )
    assert upd.status_code == 200
    assert_decimal_eq(upd.json()["amount"], "55000.00")

    delete_res = client.delete(
        f"/api/v1/businesses/{business_id}/expenses/{exp_today_id}",
        headers=headers,
    )
    assert delete_res.status_code == 200
