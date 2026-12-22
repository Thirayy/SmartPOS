from decimal import Decimal


def test_checkout_with_pb1_tax_order_type_and_report_separation(
    client, owner_factory, product_factory, checkout
):
    session, headers = owner_factory()
    business_id = session["business_id"]

    biz = client.get(f"/api/v1/businesses/{business_id}", headers=headers).json()
    assert biz["tax_enabled"] is False

    # Aktifkan pajak PB1 10%
    patch_res = client.patch(
        f"/api/v1/businesses/{business_id}",
        headers=headers,
        json={
            "name": biz["name"],
            "category": biz["category"],
            "location": biz["location"],
            "tax_enabled": True,
            "tax_name": "PB1",
            "tax_rate": "10.00",
        },
    )
    assert patch_res.status_code == 200, patch_res.text
    assert patch_res.json()["tax_enabled"] is True

    product = product_factory(
        headers,
        business_id,
        name="Nasi Goreng Spesial",
        selling_price="25000.00",
        cost_price="12000.00",
        stock=10,
    )

    # Subtotal = 2 x 25.000 = 50.000
    # Diskon = 5.000 -> Taxable = 45.000
    # PB1 10% = 4.500 -> Total bayar = 49.500
    sale_res = checkout(
        headers,
        business_id,
        {
            "payment_method": "CASH",
            "amount_received": "50000.00",
            "discount": "5000.00",
            "order_type": "DINE_IN",
            "table_number": "A-12",
            "items": [{"product_id": product["id"], "quantity": 2}],
        },
    )
    assert sale_res.status_code == 200, sale_res.text
    sale = sale_res.json()
    assert sale["order_type"] == "DINE_IN"
    assert sale["table_number"] == "A-12"
    assert Decimal(sale["subtotal"]) == Decimal("50000.00")
    assert Decimal(sale["tax_rate_snapshot"]) == Decimal("10.00")
    assert Decimal(sale["tax_amount"]) == Decimal("4500.00")
    assert Decimal(sale["total_amount"]) == Decimal("49500.00")
    assert Decimal(sale["change_amount"]) == Decimal("500.00")

    # Ubah tarif pajak toko ke 11% dan matikan pajak: struk lama harus tetap 10% (4.500)
    client.patch(
        f"/api/v1/businesses/{business_id}",
        headers=headers,
        json={
            "name": biz["name"],
            "category": biz["category"],
            "location": biz["location"],
            "tax_enabled": False,
            "tax_rate": "11.00",
        },
    )
    detail_res = client.get(
        f"/api/v1/businesses/{business_id}/sales/{sale['id']}",
        headers=headers,
    )
    saved = detail_res.json()
    assert Decimal(saved["tax_rate_snapshot"]) == Decimal("10.00")
    assert Decimal(saved["tax_amount"]) == Decimal("4500.00")
    assert Decimal(saved["total_amount"]) == Decimal("49500.00")

    # Laporan dashboard memisahkan titipan pajak dari omzet bersih & laba kotor
    report = client.get(
        f"/api/v1/businesses/{business_id}/reports/dashboard",
        headers=headers,
    ).json()
    assert report["gross_sales"] == 49500.0
    assert report["total_tax"] == 4500.0
    assert report["total_omzet"] == 45000.0
    assert report["estimated_gross_profit"] == 21000.0


def test_order_type_validation_and_whitespace_table_normalization(
    client, owner_factory, product_factory, checkout
):
    session, headers = owner_factory()
    business_id = session["business_id"]
    product = product_factory(
        headers,
        business_id,
        name="Americano",
        selling_price="15000.00",
        stock=10,
    )

    bad_order = checkout(
        headers,
        business_id,
        {
            "payment_method": "CASH",
            "amount_received": "20000.00",
            "order_type": "DRIVE_THRU",
            "items": [{"product_id": product["id"], "quantity": 1}],
        },
    )
    assert bad_order.status_code == 422

    takeaway_res = checkout(
        headers,
        business_id,
        {
            "payment_method": "QRIS",
            "amount_received": "15000.00",
            "order_type": "TAKEAWAY",
            "table_number": "   ",
            "items": [{"product_id": product["id"], "quantity": 1}],
        },
    )
    assert takeaway_res.status_code == 200
    assert takeaway_res.json()["order_type"] == "TAKEAWAY"
    assert takeaway_res.json()["table_number"] is None