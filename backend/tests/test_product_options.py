from decimal import Decimal


def test_configure_options_and_checkout_with_modifiers_and_note(
    client, owner_factory, product_factory, checkout
):
    session, headers = owner_factory()
    business_id = session["business_id"]
    product = product_factory(
        headers,
        business_id,
        name="Es Kopi Susu Gula Aren",
        sku="KOPI-AREN",
        selling_price="18000.00",
        cost_price="9000.00",
        stock=10,
    )

    put_res = client.put(
        f"/api/v1/businesses/{business_id}/products/{product['id']}/options/",
        headers=headers,
        json={
            "groups": [
                {
                    "name": "Ukuran Cup",
                    "is_required": True,
                    "min_selections": 1,
                    "max_selections": 1,
                    "items": [
                        {"name": "Regular", "price_delta": "0.00"},
                        {"name": "Large", "price_delta": "4000.00"},
                    ],
                },
                {
                    "name": "Topping & Tambahan",
                    "is_required": False,
                    "min_selections": 0,
                    "max_selections": 2,
                    "items": [
                        {"name": "Extra Shot Espresso", "price_delta": "5000.00"},
                        {"name": "Oat Milk", "price_delta": "7000.00"},
                    ],
                },
            ]
        },
    )
    assert put_res.status_code == 200, put_res.text
    groups = put_res.json()
    large_id = groups[0]["items"][1]["id"]
    extra_shot_id = groups[1]["items"][0]["id"]

    # Harga per unit = 18.000 + 4.000 (Large) + 5.000 (Extra Shot) = 27.000
    # Qty 2 = 54.000
    sale_res = checkout(
        headers,
        business_id,
        {
            "payment_method": "CASH",
            "amount_received": "60000.00",
            "discount": "0.00",
            "items": [
                {
                    "product_id": product["id"],
                    "quantity": 2,
                    "option_item_ids": [large_id, extra_shot_id],
                    "note": "es batu setengah saja",
                }
            ],
        },
    )
    assert sale_res.status_code == 200, sale_res.text
    sale = sale_res.json()
    assert Decimal(sale["total_amount"]) == Decimal("54000.00")
    assert Decimal(sale["change_amount"]) == Decimal("6000.00")

    sale_item = sale["items"][0]
    assert Decimal(sale_item["base_unit_price"]) == Decimal("18000.00")
    assert Decimal(sale_item["unit_selling_price"]) == Decimal("27000.00")
    assert Decimal(sale_item["subtotal"]) == Decimal("54000.00")
    assert sale_item["note"] == "es batu setengah saja"
    assert len(sale_item["selected_options"]) == 2

    # Ubah harga modifier setelah transaksi: struk lama harus tetap memakai harga snapshot
    update_res = client.put(
        f"/api/v1/businesses/{business_id}/products/{product['id']}/options/",
        headers=headers,
        json={
            "groups": [
                {
                    "name": "Ukuran Cup",
                    "is_required": True,
                    "min_selections": 1,
                    "max_selections": 1,
                    "items": [{"name": "Large", "price_delta": "10000.00"}],
                }
            ]
        },
    )
    assert update_res.status_code == 200

    detail_res = client.get(
        f"/api/v1/businesses/{business_id}/sales/{sale['id']}",
        headers=headers,
    )
    assert detail_res.status_code == 200
    saved_item = detail_res.json()["items"][0]
    assert Decimal(saved_item["unit_selling_price"]) == Decimal("27000.00")
    assert Decimal(saved_item["selected_options"][0]["price_delta_snapshot"]) == Decimal("4000.00")


def test_checkout_validates_required_variant_and_cross_tenant_options(
    client, owner_factory, product_factory, checkout
):
    session_a, headers_a = owner_factory()
    business_a = session_a["business_id"]
    product_a = product_factory(
        headers_a, business_a, name="Matcha Latte", selling_price="22000.00", stock=10
    )

    _, headers_b = owner_factory()
    session_b, headers_b = owner_factory()
    business_b = session_b["business_id"]
    product_b = product_factory(
        headers_b, business_b, name="Teh Tarik", selling_price="15000.00", stock=10
    )

    opt_a = client.put(
        f"/api/v1/businesses/{business_a}/products/{product_a['id']}/options/",
        headers=headers_a,
        json={
            "groups": [
                {
                    "name": "Suhu",
                    "is_required": True,
                    "min_selections": 1,
                    "max_selections": 1,
                    "items": [
                        {"name": "Hot", "price_delta": "0.00"},
                        {"name": "Ice", "price_delta": "2000.00"},
                    ],
                }
            ]
        },
    ).json()
    ice_id_a = opt_a[0]["items"][1]["id"]

    # 1. Gagal jika varian wajib tidak dipilih
    missing_variant = checkout(
        headers_a,
        business_a,
        {
            "payment_method": "CASH",
            "amount_received": "30000.00",
            "items": [{"product_id": product_a["id"], "quantity": 1, "option_item_ids": []}],
        },
    )
    assert missing_variant.status_code == 400
    assert "Suhu" in missing_variant.json()["detail"]

    # 2. Gagal jika memakai option_item_id milik bisnis lain
    cross_tenant = checkout(
        headers_b,
        business_b,
        {
            "payment_method": "CASH",
            "amount_received": "30000.00",
            "items": [
                {
                    "product_id": product_b["id"],
                    "quantity": 1,
                    "option_item_ids": [ice_id_a],
                }
            ],
        },
    )
    assert cross_tenant.status_code == 400
