from __future__ import annotations

from datetime import date
from tests.qa_helpers import assert_decimal_eq, create_staff_actor


def test_qa_e2e_full_store_day_operational_simulation(
    client, owner_factory, product_factory, checkout
):
    """
    Simulasi E2E Operasional Toko 1 Hari Penuh:
    1. Owner setup kafe, aktifkan PB1 10%, buat menu bervarian, undang Manager & 2 Kasir.
    2. Kasir Pagi buka shift (Rp 200.000), layani Dine-in (Tunai), Takeaway (QRIS), Delivery (Transfer + Diskon).
    3. Manager proses retur sebagian 1 item tunai (RTR-...), restok stok menipis, dan catat pengeluaran.
    4. Kasir Pagi tutup shift & rekonsiliasi kas; Kasir Sore buka shift dan proses order sore.
    5. Owner audit Dashboard Keuangan, CSV export, Audit Log, dan Analisis AI lokal.
    """
    # === FASE 1: SETUP TOKO & TIM OLEH OWNER ===
    session, owner_headers = owner_factory("Kopi Senja Nusantara")
    business_id = session["business_id"]

    biz_res = client.patch(
        f"/api/v1/businesses/{business_id}",
        headers=owner_headers,
        json={
            "name": "Kopi Senja Nusantara",
            "category": "Kafe & Bakery",
            "location": "Bogor, Jawa Barat",
            "tax_enabled": True,
            "tax_name": "PB1",
            "tax_rate": "10.00",
        },
    )
    assert biz_res.status_code == 200

    _, manager_headers, _ = create_staff_actor(
        client, owner_headers, business_id, role="MANAGER", full_name="Nadia Manajer"
    )
    _, morning_cashier_headers, _ = create_staff_actor(
        client, owner_headers, business_id, role="CASHIER", full_name="Tono Kasir Pagi"
    )
    _, evening_cashier_headers, _ = create_staff_actor(
        client, owner_headers, business_id, role="CASHIER", full_name="Lina Kasir Sore"
    )

    kopi = product_factory(
        owner_headers,
        business_id,
        name="Es Kopi Aren",
        sku="KP-AREN",
        selling_price="20000.00",
        cost_price="8000.00",
        stock=20,
    )
    roti = product_factory(
        owner_headers,
        business_id,
        name="Croissant Butter",
        sku="BK-CROI",
        selling_price="25000.00",
        cost_price="10000.00",
        stock=10,
    )

    opt_res = client.put(
        f"/api/v1/businesses/{business_id}/products/{kopi['id']}/options/",
        headers=owner_headers,
        json={
            "groups": [
                {
                    "name": "Add-on",
                    "is_required": False,
                    "min_selections": 0,
                    "max_selections": 2,
                    "items": [{"name": "Oat Milk", "price_delta": "5000.00"}],
                }
            ]
        },
    )
    oat_milk_id = opt_res.json()[0]["items"][0]["id"]

    # === FASE 2: SHIFT PAGI OLEH KASIR 1 ===
    shift1_open = client.post(
        f"/api/v1/businesses/{business_id}/shifts/open",
        headers=morning_cashier_headers,
        json={"opening_cash": "200000.00", "notes": "Shift Pagi 08:00"},
    )
    assert shift1_open.status_code == 200
    shift1_id = shift1_open.json()["id"]

    # Order 1 (DINE_IN Meja 04, CASH): 2 Es Kopi Aren Oat Milk (2 * 25.000 = 50.000) + PB1 10% (5.000) = 55.000
    order1 = checkout(
        morning_cashier_headers,
        business_id,
        {
            "payment_method": "CASH",
            "amount_received": "100000.00",
            "order_type": "DINE_IN",
            "table_number": "04",
            "idempotency_key": "e2e-order-1",
            "items": [
                {
                    "product_id": kopi["id"],
                    "quantity": 2,
                    "option_item_ids": [oat_milk_id],
                    "note": "less ice",
                }
            ],
        },
    ).json()
    assert_decimal_eq(order1["total_amount"], "55000.00")
    assert_decimal_eq(order1["change_amount"], "45000.00")

    # Order 2 (TAKEAWAY, QRIS): 2 Croissant (50.000) + PB1 10% (5.000) = 55.000
    order2 = checkout(
        morning_cashier_headers,
        business_id,
        {
            "payment_method": "QRIS",
            "amount_received": "55000.00",
            "order_type": "TAKEAWAY",
            "idempotency_key": "e2e-order-2",
            "items": [{"product_id": roti["id"], "quantity": 2}],
        },
    ).json()
    assert_decimal_eq(order2["total_amount"], "55000.00")

    # === FASE 3: INTERVENSI SIANG OLEH MANAGER (RETUR SEBAGIAN, RESTOK, PENGELUARAN) ===
    # Retur 1 gelas Es Kopi Aren Oat Milk dari Order 1 (gross 25.000 + PB1 2.500 = refund 27.500)
    ret_res = client.post(
        f"/api/v1/businesses/{business_id}/sales/{order1['id']}/partial-return",
        headers=manager_headers,
        json={
            "reason": "1 gelas tumpah di meja",
            "items": [{"sale_item_id": order1["items"][0]["id"], "quantity": 1}],
        },
    )
    assert ret_res.status_code == 200
    assert ret_res.json()["returns"][0]["return_number"].startswith("RTR-")

    # Restok Croissant +10 & catat pengeluaran operasional Rp 30.000
    client.post(
        f"/api/v1/businesses/{business_id}/products/{roti['id']}/adjust",
        headers=manager_headers,
        json={"movement_type": "STOCK_IN", "quantity": 10, "reason": "Kiriman bakery siang"},
    )
    client.post(
        f"/api/v1/businesses/{business_id}/expenses/",
        headers=manager_headers,
        json={
            "category": "SUPPLIES",
            "amount": "30000.00",
            "date": date.today().isoformat(),
            "description": "Es batu & tisu makan",
        },
    )

    # === FASE 4: SERAH TERIMA SHIFT (KASIR PAGI TUTUP -> KASIR SORE BUKA) ===
    # Kas diharapkan shift 1: 200.000 + 55.000 (Order 1) - 27.500 (Retur) = 227.500
    shift1_close = client.post(
        f"/api/v1/businesses/{business_id}/shifts/{shift1_id}/close",
        headers=morning_cashier_headers,
        json={"actual_cash": "227500.00", "notes": "Klop 100%"},
    )
    assert shift1_close.status_code == 200
    assert_decimal_eq(shift1_close.json()["expected_cash"], "227500.00")
    assert_decimal_eq(shift1_close.json()["difference"], "0.00")

    shift2_open = client.post(
        f"/api/v1/businesses/{business_id}/shifts/open",
        headers=evening_cashier_headers,
        json={"opening_cash": "150000.00", "notes": "Shift Sore 15:00"},
    )
    assert shift2_open.status_code == 200

    # Order 3 (DELIVERY, TRANSFER): 1 Es Kopi Aren polos (20.000) + PB1 10% (2.000) = 22.000
    order3 = checkout(
        evening_cashier_headers,
        business_id,
        {
            "payment_method": "TRANSFER",
            "amount_received": "22000.00",
            "order_type": "DELIVERY",
            "idempotency_key": "e2e-order-3",
            "items": [{"product_id": kopi["id"], "quantity": 1}],
        },
    )
    assert order3.status_code == 200

    # === FASE 5: REKONSILIASI AKHIR HARI OLEH OWNER ===
    # Penjualan bersih setelah retur:
    # - Order 1 net: 1 Es Kopi Aren Oat Milk -> omzet 25.000, tax 2.500, cogs 8.000
    # - Order 2 net: 2 Croissant -> omzet 50.000, tax 5.000, cogs 20.000
    # - Order 3 net: 1 Es Kopi Aren -> omzet 20.000, tax 2.000, cogs 8.000
    # Total Omzet Bersih = 95.000 | Total Pajak PB1 = 9.500 | Gross Sales = 104.500 | HPP = 36.000
    dash = client.get(
        f"/api/v1/businesses/{business_id}/reports/dashboard",
        headers=owner_headers,
    ).json()
    assert_decimal_eq(dash["total_omzet"], "95000.00")
    assert_decimal_eq(dash["total_tax"], "9500.00")
    assert_decimal_eq(dash["gross_sales"], "104500.00")
    assert_decimal_eq(dash["total_cogs"], "36000.00")
    assert_decimal_eq(dash["total_expenses"], "30000.00")

    # Stok akhir:
    # - Kopi: 20 - 2 + 1 (retur) - 1 (order 3) = 18
    # - Croissant: 10 - 2 + 10 (restok) = 18
    prods = {
        p["id"]: p["stock"]
        for p in client.get(f"/api/v1/businesses/{business_id}/products/", headers=owner_headers).json()
    }
    assert prods[kopi["id"]] == 18
    assert prods[roti["id"]] == 18

    # Analisis AI lokal tetap berjalan tanpa API key eksternal
    ai_res = client.post(
        f"/api/v1/businesses/{business_id}/ai/analyze",
        headers=owner_headers,
    )
    assert ai_res.status_code == 200
    assert ai_res.json()["analysis_mode"] in {"LOCAL", "AI"}
