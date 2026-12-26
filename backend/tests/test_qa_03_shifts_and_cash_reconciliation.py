from __future__ import annotations

from tests.qa_helpers import assert_decimal_eq, create_staff_actor


def test_qa_shift_01_cashier_shift_state_machine_and_cash_drawer_math(
    client, owner_factory, product_factory, checkout
):
    session, owner_headers = owner_factory()
    business_id = session["business_id"]

    _, cashier_headers, _ = create_staff_actor(
        client, owner_headers, business_id, role="CASHIER", full_name="Rina Kasir"
    )
    _, manager_headers, _ = create_staff_actor(
        client, owner_headers, business_id, role="MANAGER", full_name="Dedi Manajer"
    )

    item = product_factory(
        owner_headers,
        business_id,
        name="Kopi Tubruk",
        selling_price="15000.00",
        cost_price="5000.00",
        stock=50,
    )

    # 1. Kasir tanpa shift terbuka wajib ditolak saat checkout
    blocked_checkout = checkout(
        cashier_headers,
        business_id,
        {
            "payment_method": "CASH",
            "amount_received": "20000.00",
            "items": [{"product_id": item["id"], "quantity": 1}],
        },
    )
    assert blocked_checkout.status_code == 400

    # 2. Manager tetap boleh checkout tanpa membuka shift
    mgr_checkout = checkout(
        manager_headers,
        business_id,
        {
            "payment_method": "CASH",
            "amount_received": "15000.00",
            "items": [{"product_id": item["id"], "quantity": 1}],
        },
    )
    assert mgr_checkout.status_code == 200

    # 3. Kasir buka shift dengan kas awal Rp 100.000
    open_res = client.post(
        f"/api/v1/businesses/{business_id}/shifts/open",
        headers=cashier_headers,
        json={"opening_cash": "100000.00", "notes": "Shift Pagi"},
    )
    assert open_res.status_code == 200, open_res.text
    shift = open_res.json()
    shift_id = shift["id"]
    assert shift["status"] == "OPEN"
    assert_decimal_eq(shift["opening_cash"], "100000.00")

    # 4. Tidak boleh buka shift kedua saat shift pertama masih OPEN
    dup_open = client.post(
        f"/api/v1/businesses/{business_id}/shifts/open",
        headers=cashier_headers,
        json={"opening_cash": "50000.00"},
    )
    assert dup_open.status_code == 400

    # 5. Transaksi Tunai Rp 30.000 (bayar Rp 50.000, kembali Rp 20.000) -> laci bertambah net Rp 30.000
    cash_sale = checkout(
        cashier_headers,
        business_id,
        {
            "payment_method": "CASH",
            "amount_received": "50000.00",
            "items": [{"product_id": item["id"], "quantity": 2}],
        },
    )
    assert cash_sale.status_code == 200
    cash_sale_data = cash_sale.json()

    # 6. Transaksi QRIS Rp 45.000 & TRANSFER Rp 30.000 -> TIDAK menambah expected_cash laci tunai
    qris_sale = checkout(
        cashier_headers,
        business_id,
        {
            "payment_method": "QRIS",
            "amount_received": "45000.00",
            "items": [{"product_id": item["id"], "quantity": 3}],
        },
    )
    assert qris_sale.status_code == 200

    transfer_sale = checkout(
        cashier_headers,
        business_id,
        {
            "payment_method": "TRANSFER",
            "amount_received": "30000.00",
            "items": [{"product_id": item["id"], "quantity": 2}],
        },
    )
    assert transfer_sale.status_code == 200

    # 7. Retur sebagian Rp 15.000 pada transaksi tunai -> expected_cash berkurang Rp 15.000
    sale_item_id = cash_sale_data["items"][0]["id"]
    ret_res = client.post(
        f"/api/v1/businesses/{business_id}/sales/{cash_sale_data['id']}/partial-return",
        headers=manager_headers,
        json={
            "reason": "1 kopi salah pesanan",
            "items": [{"sale_item_id": sale_item_id, "quantity": 1}],
        },
    )
    assert ret_res.status_code == 200

    # Cek shift aktif: 100.000 + 30.000 - 15.000 = 115.000 (1 transaksi tunai pada shift ini)
    active_res = client.get(
        f"/api/v1/businesses/{business_id}/shifts/active",
        headers=cashier_headers,
    )
    assert active_res.status_code == 200
    active_shift = active_res.json()
    assert_decimal_eq(active_shift["total_cash_sales"], "30000.00")
    assert_decimal_eq(active_shift["total_cash_refunds"], "15000.00")
    assert_decimal_eq(active_shift["expected_cash"], "115000.00")
    assert active_shift["total_transactions"] == 1

    # 8. Tutup shift dengan kas aktual Rp 113.000 -> selisih -Rp 2.000
    close_res = client.post(
        f"/api/v1/businesses/{business_id}/shifts/{shift_id}/close",
        headers=cashier_headers,
        json={"actual_cash": "113000.00", "notes": "Kurang receh Rp 2.000"},
    )
    assert close_res.status_code == 200, close_res.text
    closed = close_res.json()
    assert closed["status"] == "CLOSED"
    assert_decimal_eq(closed["expected_cash"], "115000.00")
    assert_decimal_eq(closed["actual_cash"], "113000.00")
    assert_decimal_eq(closed["difference"], "-2000.00")

    # 9. Shift aktif sekarang None, dan menutup ulang shift bersifat idempoten tanpa menimpa angka asli
    after_close_active = client.get(
        f"/api/v1/businesses/{business_id}/shifts/active",
        headers=cashier_headers,
    )
    assert after_close_active.status_code == 200
    assert after_close_active.json() is None

    reclose = client.post(
        f"/api/v1/businesses/{business_id}/shifts/{shift_id}/close",
        headers=cashier_headers,
        json={"actual_cash": "999999.00"},
    )
    assert reclose.status_code == 200
    reclosed = reclose.json()
    assert_decimal_eq(reclosed["actual_cash"], "113000.00")
    assert_decimal_eq(reclosed["difference"], "-2000.00")
    assert reclosed["closed_at"] == closed["closed_at"]
