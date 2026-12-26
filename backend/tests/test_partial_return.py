from decimal import Decimal


def test_partial_return_restores_stock_updates_reports_and_shift_cash(
    client, owner_factory, product_factory
):
    session, owner_headers = owner_factory()
    business_id = session["business_id"]
    _, other_owner_headers = owner_factory()

    # Aktifkan pajak PB1 10%
    biz_res = client.get(
        f"/api/v1/businesses/{business_id}",
        headers=owner_headers,
    )
    biz = biz_res.json() if biz_res.status_code == 200 else {}
    tax_res = client.patch(
        f"/api/v1/businesses/{business_id}",
        headers=owner_headers,
        json={
            "name": biz.get("name", "Kafe Uji"),
            "category": biz.get("category", "F&B"),
            "location": biz.get("location", "Bogor"),
            "tax_enabled": True,
            "tax_name": "PB1",
            "tax_rate": "10.00",
        },
    )
    assert tax_res.status_code == 200, tax_res.text

    # Buka shift tunai dengan kas awal Rp 100.000
    open_shift_res = client.post(
        f"/api/v1/businesses/{business_id}/shifts/open",
        headers=owner_headers,
        json={"opening_cash": "100000.00"},
    )
    assert open_shift_res.status_code == 200, open_shift_res.text

    coffee = product_factory(
        owner_headers,
        business_id,
        name="Kopi Susu",
        sku="KP-01",
        selling_price="20000.00",
        cost_price="8000.00",
        stock=10,
    )
    croissant = product_factory(
        owner_headers,
        business_id,
        name="Butter Croissant",
        sku="CR-01",
        selling_price="30000.00",
        cost_price="12000.00",
        stock=5,
    )

    # Checkout: 2 Kopi Susu (40.000) + 1 Croissant (30.000) = 70.000
    # Diskon 7.000 (10% proporsional) -> Taxable 63.000 -> PB1 10% = 6.300 -> Total 69.300
    sale_res = client.post(
        f"/api/v1/businesses/{business_id}/sales/checkout",
        headers=owner_headers,
        json={
            "payment_method": "CASH",
            "amount_received": "70000.00",
            "discount": "7000.00",
            "idempotency_key": "partial-ret-1",
            "items": [
                {"product_id": coffee["id"], "quantity": 2},
                {"product_id": croissant["id"], "quantity": 1},
            ],
        },
    )
    assert sale_res.status_code == 200, sale_res.text
    sale = sale_res.json()
    sale_id = sale["id"]
    coffee_line = next(i for i in sale["items"] if i["product_id"] == coffee["id"])
    croissant_line = next(i for i in sale["items"] if i["product_id"] == croissant["id"])

    # 1. Retur sebagian: 1 Kopi Susu (20.000 gross, diskon 2.000, taxable 18.000, PB1 1.800 -> refund 19.800)
    part1_res = client.post(
        f"/api/v1/businesses/{business_id}/sales/{sale_id}/partial-return",
        headers=owner_headers,
        json={
            "reason": "1 gelas kopi tumpah sebelum dibawa",
            "items": [{"sale_item_id": coffee_line["id"], "quantity": 1}],
        },
    )
    assert part1_res.status_code == 200, part1_res.text
    after_part1 = part1_res.json()
    assert after_part1["status"] == "COMPLETED"
    assert Decimal(str(after_part1["returned_amount"])) == Decimal("19800.00")
    assert len(after_part1["returns"]) == 1
    assert Decimal(str(after_part1["returns"][0]["refunded_discount"])) == Decimal("2000.00")
    assert Decimal(str(after_part1["returns"][0]["refunded_tax"])) == Decimal("1800.00")

    updated_coffee_line = next(
        i for i in after_part1["items"] if i["id"] == coffee_line["id"]
    )
    assert updated_coffee_line["quantity"] == 2
    assert updated_coffee_line["returned_quantity"] == 1
    assert updated_coffee_line["remaining_quantity"] == 1

    # Cek stok produk pulih +1 (dari 8 jadi 9)
    prods_after_1 = {
        p["id"]: p
        for p in client.get(
            f"/api/v1/businesses/{business_id}/products/", headers=owner_headers
        ).json()
    }
    assert prods_after_1[coffee["id"]]["stock"] == 9
    assert prods_after_1[croissant["id"]]["stock"] == 4

    # Cek validasi: melebihi sisa quantity ditolak
    over_res = client.post(
        f"/api/v1/businesses/{business_id}/sales/{sale_id}/partial-return",
        headers=owner_headers,
        json={
            "reason": "Coba retur lebih",
            "items": [{"sale_item_id": coffee_line["id"], "quantity": 2}],
        },
    )
    assert over_res.status_code == 400

    # Cek validasi: cancel penuh ditolak karena sudah ada partial return
    cancel_after_partial = client.post(
        f"/api/v1/businesses/{business_id}/sales/{sale_id}/cancel",
        headers=owner_headers,
        json={"reason": "Coba batal penuh"},
    )
    assert cancel_after_partial.status_code == 400

    # Cek laporan dashboard: gross 69.300 - 19.800 = 49.500, tax 6.300 - 1.800 = 4.500, omzet 45.000
    dash = client.get(
        f"/api/v1/businesses/{business_id}/reports/dashboard",
        headers=owner_headers,
    ).json()
    assert Decimal(str(dash["gross_sales"])) == Decimal("49500.00")
    assert Decimal(str(dash["total_tax"])) == Decimal("4500.00")
    assert Decimal(str(dash["total_omzet"])) == Decimal("45000.00")
    assert Decimal(str(dash["total_cogs"])) == Decimal("20000.00")

    # Cek shift aktif: kas awal 100.000 + jual 69.300 - refund 19.800 = 149.500
    shift_active = client.get(
        f"/api/v1/businesses/{business_id}/shifts/active",
        headers=owner_headers,
    ).json()
    assert Decimal(str(shift_active["total_cash_refunds"])) == Decimal("19800.00")
    assert Decimal(str(shift_active["expected_cash"])) == Decimal("149500.00")

    # 2. Retur sebagian kedua untuk seluruh sisa item (1 Kopi + 1 Croissant -> refund sisa 49.500)
    part2_res = client.post(
        f"/api/v1/businesses/{business_id}/sales/{sale_id}/partial-return",
        headers=owner_headers,
        json={
            "reason": "Pelanggan membatalkan sisa pesanan",
            "items": [
                {"sale_item_id": coffee_line["id"], "quantity": 1},
                {"sale_item_id": croissant_line["id"], "quantity": 1},
            ],
        },
    )
    assert part2_res.status_code == 200, part2_res.text
    after_part2 = part2_res.json()
    assert Decimal(str(after_part2["returned_amount"])) == Decimal("69300.00")
    assert len(after_part2["returns"]) == 2

    # Isolasi lintas bisnis harus 404
    cross_res = client.post(
        f"/api/v1/businesses/{business_id}/sales/{sale_id}/partial-return",
        headers=other_owner_headers,
        json={
            "reason": "Akses ilegal",
            "items": [{"sale_item_id": coffee_line["id"], "quantity": 1}],
        },
    )
    assert cross_res.status_code == 404
