from __future__ import annotations

import csv
import io
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from decimal import Decimal
from fastapi.testclient import TestClient

from app.main import app
from tests.qa_helpers import assert_decimal_eq


def test_qa_boundary_01_tax_rounding_100_percent_discount_and_underpayment(
    client, owner_factory, product_factory, checkout
):
    session, headers = owner_factory()
    business_id = session["business_id"]

    # Aktifkan PB1 11% untuk menguji pembulatan angka ganjil
    client.patch(
        f"/api/v1/businesses/{business_id}",
        headers=headers,
        json={
            "name": "Toko Presisi",
            "category": "F&B",
            "location": "Jakarta",
            "tax_enabled": True,
            "tax_name": "PB1",
            "tax_rate": "11.00",
        },
    )

    product = product_factory(
        headers,
        business_id,
        name="Snack Ganjil",
        selling_price="12345.00",
        cost_price="6000.00",
        stock=20,
    )

    # 1. Pembulatan PB1 11% dari 12.345 = 1357.95 -> tetap eksak 2 desimal, total = 13.702.95
    sale_res = checkout(
        headers,
        business_id,
        {
            "payment_method": "QRIS",
            "amount_received": "13702.95",
            "discount": "0.00",
            "items": [{"product_id": product["id"], "quantity": 1}],
        },
    )
    assert sale_res.status_code == 200, sale_res.text
    sale = sale_res.json()
    assert_decimal_eq(sale["subtotal"], "12345.00")
    assert_decimal_eq(sale["tax_amount"], "1357.95")
    assert_decimal_eq(sale["total_amount"], "13702.95")

    # 2. Diskon 100% (voucher promo penuh) -> taxable = 0, tax = 0, total = 0
    free_promo = checkout(
        headers,
        business_id,
        {
            "payment_method": "CASH",
            "amount_received": "0.00",
            "discount": "12345.00",
            "items": [{"product_id": product["id"], "quantity": 1}],
        },
    )
    assert free_promo.status_code == 200, free_promo.text
    assert_decimal_eq(free_promo.json()["tax_amount"], "0.00")
    assert_decimal_eq(free_promo.json()["total_amount"], "0.00")

    # 3. Uang diterima kurang dari total tagihan -> ditolak (400)
    underpaid = checkout(
        headers,
        business_id,
        {
            "payment_method": "CASH",
            "amount_received": "10000.00",
            "discount": "0.00",
            "items": [{"product_id": product["id"], "quantity": 1}],
        },
    )
    assert underpaid.status_code == 400


def test_qa_concurrency_01_last_stock_race_condition_protection(
    client, owner_factory, product_factory
):
    session, headers = owner_factory()
    business_id = session["business_id"]

    scarce_item = product_factory(
        headers,
        business_id,
        name="Croissant Terakhir",
        selling_price="25000.00",
        cost_price="10000.00",
        stock=1,
    )

    def attempt_buy(idx: int) -> int:
        with TestClient(app) as local_client:
            res = local_client.post(
                f"/api/v1/businesses/{business_id}/sales/checkout",
                headers=headers,
                json={
                    "payment_method": "CASH",
                    "amount_received": "25000.00",
                    "idempotency_key": f"race-key-{idx}",
                    "items": [{"product_id": scarce_item["id"], "quantity": 1}],
                },
            )
            return res.status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = list(pool.map(attempt_buy, [1, 2]))

    assert sorted(statuses) == [200, 400], f"Unexpected race statuses: {statuses}"

    products = client.get(f"/api/v1/businesses/{business_id}/products/", headers=headers).json()
    final_stock = next(p["stock"] for p in products if p["id"] == scarce_item["id"])
    assert final_stock == 0


def test_qa_audit_and_csv_01_trail_snapshots_and_export_integrity(
    client, owner_factory, product_factory, checkout
):
    session, headers = owner_factory()
    business_id = session["business_id"]

    prod = product_factory(
        headers,
        business_id,
        name="Es Cokelat Klasik",
        sku="COK-01",
        selling_price="20000.00",
        cost_price="9000.00",
        stock=10,
    )

    # Ubah harga -> audit trail harus merekam before_data & after_data
    client.patch(
        f"/api/v1/businesses/{business_id}/products/{prod['id']}",
        headers=headers,
        json={"selling_price": "22000.00"},
    )

    # Checkout 2 item -> stok jadi 8
    sale = checkout(
        headers,
        business_id,
        {
            "payment_method": "CASH",
            "amount_received": "50000.00",
            "order_type": "TAKEAWAY",
            "items": [{"product_id": prod["id"], "quantity": 2}],
        },
    ).json()

    # Catat 1 pengeluaran
    client.post(
        f"/api/v1/businesses/{business_id}/expenses/",
        headers=headers,
        json={
            "category": "SUPPLIES",
            "amount": "15000.00",
            "date": date.today().isoformat(),
            "description": "Bubuk cokelat cadangan",
        },
    )

    # 1. Verifikasi Audit Log
    audit_res = client.get(f"/api/v1/businesses/{business_id}/audit/", headers=headers)
    assert audit_res.status_code == 200
    logs = audit_res.json()
    assert len(logs) >= 3
    product_updates = [l for l in logs if l["entity_type"] == "PRODUCT" and l["after_data"]]
    assert len(product_updates) >= 1

    # 2. Verifikasi struktur & isi ketiga file ekspor CSV
    sales_csv = client.get(f"/api/v1/businesses/{business_id}/reports/export/sales.csv", headers=headers)
    assert sales_csv.status_code == 200
    assert "text/csv" in sales_csv.headers["content-type"]
    sales_rows = list(csv.reader(io.StringIO(sales_csv.text.lstrip("\ufeff"))))
    assert len(sales_rows) == 2  # 1 header + 1 transaksi
    assert sale["transaction_number"] in sales_rows[1]

    exp_csv = client.get(f"/api/v1/businesses/{business_id}/reports/export/expenses.csv", headers=headers)
    assert exp_csv.status_code == 200
    exp_rows = list(csv.reader(io.StringIO(exp_csv.text.lstrip("\ufeff"))))
    assert len(exp_rows) == 2
    assert any("Bubuk cokelat cadangan" in cell for cell in exp_rows[1])

    inv_csv = client.get(f"/api/v1/businesses/{business_id}/reports/export/inventory.csv", headers=headers)
    assert inv_csv.status_code == 200
    inv_rows = list(csv.reader(io.StringIO(inv_csv.text.lstrip("\ufeff"))))
    assert len(inv_rows) >= 3  # 1 header + Initial Stock + SALE
