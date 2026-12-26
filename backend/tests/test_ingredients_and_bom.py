from decimal import Decimal


def test_ingredients_bom_checkout_deduction_return_and_waste(
    client, owner_factory, product_factory, checkout
):
    session, owner_headers = owner_factory()
    business_id = session["business_id"]
    _, other_owner_headers = owner_factory()

    coffee_res = client.post(
        f"/api/v1/businesses/{business_id}/ingredients/",
        headers=owner_headers,
        json={
            "name": "Biji Kopi Arabika",
            "sku": "ING-KOPI",
            "unit": "gram",
            "current_stock": "100.000",
            "low_stock_threshold": "30.000",
            "unit_cost": "250.00",
        },
    )
    assert coffee_res.status_code == 200, coffee_res.text
    coffee = coffee_res.json()

    milk_res = client.post(
        f"/api/v1/businesses/{business_id}/ingredients/",
        headers=owner_headers,
        json={
            "name": "Susu Segar UHT",
            "sku": "ING-SUSU",
            "unit": "ml",
            "current_stock": "500.000",
            "low_stock_threshold": "200.000",
            "unit_cost": "20.00",
        },
    )
    assert milk_res.status_code == 200, milk_res.text
    milk = milk_res.json()

    product = product_factory(
        owner_headers,
        business_id,
        name="Kopi Susu Signature",
        sku="KSS-01",
        selling_price="22000.00",
        cost_price="8000.00",
        stock=20,
    )

    recipe_res = client.put(
        f"/api/v1/businesses/{business_id}/products/{product['id']}/recipe",
        headers=owner_headers,
        json={
            "items": [
                {"ingredient_id": coffee["id"], "quantity_required": "20.000"},
                {"ingredient_id": milk["id"], "quantity_required": "150.000"},
            ]
        },
    )
    assert recipe_res.status_code == 200, recipe_res.text
    assert Decimal(str(recipe_res.json()["estimated_recipe_cost"])) == Decimal("8000.00")

    sale_res = checkout(
        owner_headers,
        business_id,
        {
            "payment_method": "CASH",
            "amount_received": "50000.00",
            "discount": "0.00",
            "idempotency_key": "bom-checkout-1",
            "items": [{"product_id": product["id"], "quantity": 2}],
        },
    )
    assert sale_res.status_code == 200, sale_res.text
    sale_id = sale_res.json()["id"]

    ing_list = client.get(
        f"/api/v1/businesses/{business_id}/ingredients/",
        headers=owner_headers,
    ).json()
    by_id = {item["id"]: item for item in ing_list}
    assert Decimal(str(by_id[coffee["id"]]["current_stock"])) == Decimal("60.000")
    assert Decimal(str(by_id[milk["id"]]["current_stock"])) == Decimal("200.000")

    insufficient_res = checkout(
        owner_headers,
        business_id,
        {
            "payment_method": "CASH",
            "amount_received": "50000.00",
            "discount": "0.00",
            "idempotency_key": "bom-checkout-insufficient",
            "items": [{"product_id": product["id"], "quantity": 2}],
        },
    )
    assert insufficient_res.status_code == 400
    assert "Susu Segar UHT" in insufficient_res.json()["detail"]

    waste_res = client.post(
        f"/api/v1/businesses/{business_id}/ingredients/{milk['id']}/adjust",
        headers=owner_headers,
        json={
            "movement_type": "WASTE",
            "quantity": "50.000",
            "reason": "Susu tumpah saat steaming",
        },
    )
    assert waste_res.status_code == 200, waste_res.text
    assert Decimal(str(waste_res.json()["current_stock"])) == Decimal("150.000")

    cancel_res = client.post(
        f"/api/v1/businesses/{business_id}/sales/{sale_id}/cancel",
        headers=owner_headers,
        json={"reason": "Salah input pesanan"},
    )
    assert cancel_res.status_code == 200, cancel_res.text

    ing_after = client.get(
        f"/api/v1/businesses/{business_id}/ingredients/",
        headers=owner_headers,
    ).json()
    by_id_after = {item["id"]: item for item in ing_after}
    assert Decimal(str(by_id_after[coffee["id"]]["current_stock"])) == Decimal("100.000")
    assert Decimal(str(by_id_after[milk["id"]]["current_stock"])) == Decimal("450.000")

    assert (
        client.get(
            f"/api/v1/businesses/{business_id}/ingredients/",
            headers=other_owner_headers,
        ).status_code
        == 404
    )
    movements = client.get(
        f"/api/v1/businesses/{business_id}/ingredients/movements",
        headers=owner_headers,
    ).json()
    assert {"STOCK_IN", "SALE_DEDUCT", "WASTE", "SALE_RETURN"}.issubset(
        {m["movement_type"] for m in movements}
    )
