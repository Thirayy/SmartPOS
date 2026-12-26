from datetime import date, datetime

from app.core.database import SessionLocal
from app.sales.models import Sale


def _checkout(client, headers, business_id, product_id, key):
    response = client.post(
        f"/api/v1/businesses/{business_id}/sales/checkout",
        headers=headers,
        json={
            "payment_method": "CASH",
            "amount_received": "10000.00",
            "discount": "0.00",
            "idempotency_key": key,
            "items": [{"product_id": product_id, "quantity": 1}],
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


def _create_expense(client, headers, business_id, amount, expense_date):
    response = client.post(
        f"/api/v1/businesses/{business_id}/expenses/",
        headers=headers,
        json={
            "category": "SUPPLIES",
            "amount": amount,
            "date": expense_date,
            "description": "Pengeluaran uji periode",
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_dashboard_report_filters_sales_and_expenses_by_period(
    client, owner_factory, product_factory
):
    session, headers = owner_factory()
    business_id = session["business_id"]
    product = product_factory(
        headers,
        business_id,
        name="Kopi Filter",
        selling_price="10000.00",
        cost_price="6000.00",
        stock=10,
    )

    old_sale = _checkout(
        client, headers, business_id, product["id"], "period-old"
    )
    _checkout(client, headers, business_id, product["id"], "period-new")

    with SessionLocal() as db:
        db.query(Sale).filter(Sale.id == old_sale["id"]).update(
            {"created_at": datetime(2020, 1, 15, 10, 0, 0)}
        )
        db.commit()

    _create_expense(client, headers, business_id, "20000.00", "2020-01-10")
    _create_expense(
        client, headers, business_id, "5000.00", date.today().isoformat()
    )

    endpoint = f"/api/v1/businesses/{business_id}/reports/dashboard"

    all_time = client.get(endpoint, headers=headers)
    assert all_time.status_code == 200, all_time.text
    all_data = all_time.json()
    assert all_data["total_transactions"] == 2
    assert all_data["total_omzet"] == 20000.0
    assert all_data["total_expenses"] == 25000.0
    assert all_data["best_sellers"][0]["total_sold"] == 2
    assert all_data["start_date"] is None
    assert all_data["end_date"] is None

    period = client.get(
        endpoint,
        headers=headers,
        params={"start_date": "2020-01-01", "end_date": "2020-01-31"},
    )
    assert period.status_code == 200, period.text
    period_data = period.json()
    assert period_data["total_transactions"] == 1
    assert period_data["total_omzet"] == 10000.0
    assert period_data["total_cogs"] == 6000.0
    assert period_data["estimated_gross_profit"] == 4000.0
    assert period_data["total_expenses"] == 20000.0
    assert period_data["estimated_operating_result"] == -16000.0
    assert period_data["best_sellers"][0]["total_sold"] == 1
    assert period_data["start_date"] == "2020-01-01"
    assert period_data["end_date"] == "2020-01-31"

    empty = client.get(
        endpoint,
        headers=headers,
        params={"start_date": "2019-01-01", "end_date": "2019-12-31"},
    )
    assert empty.status_code == 200, empty.text
    assert empty.json()["total_transactions"] == 0
    assert empty.json()["total_expenses"] == 0.0


def test_dashboard_report_uses_configured_business_timezone(
    client, owner_factory, product_factory
):
    session, headers = owner_factory()
    business_id = session["business_id"]
    product = product_factory(
        headers,
        business_id,
        name="Kopi Zona Waktu",
        selling_price="10000.00",
        cost_price="6000.00",
        stock=10,
    )

    january_sale = _checkout(
        client, headers, business_id, product["id"], "timezone-january"
    )
    february_sale = _checkout(
        client, headers, business_id, product["id"], "timezone-february"
    )

    with SessionLocal() as db:
        db.query(Sale).filter(Sale.id == january_sale["id"]).update(
            {"created_at": datetime(2020, 1, 15, 10, 0, 0)}
        )
        db.query(Sale).filter(Sale.id == february_sale["id"]).update(
            {"created_at": datetime(2020, 1, 31, 18, 30, 0)}
        )
        db.commit()

    endpoint = f"/api/v1/businesses/{business_id}/reports/dashboard"

    january = client.get(
        endpoint,
        headers=headers,
        params={"start_date": "2020-01-01", "end_date": "2020-01-31"},
    )
    assert january.status_code == 200, january.text
    assert january.json()["total_transactions"] == 1
    assert january.json()["total_omzet"] == 10000.0

    february = client.get(
        endpoint,
        headers=headers,
        params={"start_date": "2020-02-01", "end_date": "2020-02-29"},
    )
    assert february.status_code == 200, february.text
    assert february.json()["total_transactions"] == 1
    assert february.json()["total_omzet"] == 10000.0


def test_dashboard_report_rejects_inverted_period(client, owner_factory):
    session, headers = owner_factory()
    business_id = session["business_id"]

    response = client.get(
        f"/api/v1/businesses/{business_id}/reports/dashboard",
        headers=headers,
        params={"start_date": "2020-02-01", "end_date": "2020-01-01"},
    )

    assert response.status_code == 400
    assert "Tanggal mulai" in response.json()["detail"]


def test_export_reports_csv_content_period_and_access_control(
    client, owner_factory, product_factory
):
    owner_session, owner_headers = owner_factory()
    business_id = owner_session["business_id"]
    _, other_owner_headers = owner_factory()

    # Buat akun CASHIER di bisnis yang sama
    member_res = client.post(
        f"/api/v1/businesses/{business_id}/members/",
        headers=owner_headers,
        json={
            "email": "kasir-report@example.com",
            "full_name": "Kasir Laporan",
            "password": "MemberPassword123!",
            "role": "CASHIER",
        },
    )
    assert member_res.status_code == 200, member_res.text
    cashier_login = client.post(
        "/api/v1/auth/login",
        json={"email": "kasir-report@example.com", "password": "MemberPassword123!"},
    )
    assert cashier_login.status_code == 200, cashier_login.text
    cashier_headers = {"Authorization": f"Bearer {cashier_login.json()['access_token']}"}

    # Aktifkan pajak PB1 10% agar pemisahan omzet bersih dan pajak terverifikasi
    tax_res = client.patch(
        f"/api/v1/businesses/{business_id}",
        headers=owner_headers,
        json={"name": "Toko Test", "category": "F&B", "location": "Jakarta", "tax_enabled": True, "tax_name": "PB1", "tax_rate": "10.00"},
    )
    assert tax_res.status_code == 200, tax_res.text

    product = product_factory(
        owner_headers,
        business_id,
        name="Kopi Susu Gula Aren",
        sku="KSGA-01",
        selling_price="20000.00",
        cost_price="10000.00",
        stock=15,
    )

    checkout_res = client.post(
        f"/api/v1/businesses/{business_id}/sales/checkout",
        headers=owner_headers,
        json={
            "order_type": "DINE_IN",
            "table_number": "A-01",
            "payment_method": "CASH",
            "amount_received": "25000.00",
            "discount": "0.00",
            "idempotency_key": "export-csv-sale-1",
            "items": [
                {
                    "product_id": product["id"],
                    "quantity": 1,
                    "note": "Es sedang",
                }
            ],
        },
    )
    assert checkout_res.status_code == 200, checkout_res.text
    tx_number = checkout_res.json()["transaction_number"]

    today_str = date.today().isoformat()
    _create_expense(client, owner_headers, business_id, "15000.00", today_str)

    # 1. Ekspor penjualan CSV
    sales_csv_res = client.get(
        f"/api/v1/businesses/{business_id}/reports/export/sales.csv",
        headers=owner_headers,
        params={"start_date": today_str, "end_date": today_str},
    )
    assert sales_csv_res.status_code == 200, sales_csv_res.text
    sales_csv_text = sales_csv_res.content.decode("utf-8-sig")
    assert tx_number in sales_csv_text
    assert "Kopi Susu Gula Aren x1 [Catatan: Es sedang]" in sales_csv_text
    assert "2000.00" in sales_csv_text
    assert "20000.00" in sales_csv_text
    assert "22000.00" in sales_csv_text

    # 2. Ekspor pengeluaran CSV
    exp_csv_res = client.get(
        f"/api/v1/businesses/{business_id}/reports/export/expenses.csv",
        headers=owner_headers,
        params={"start_date": today_str, "end_date": today_str},
    )
    assert exp_csv_res.status_code == 200, exp_csv_res.text
    assert "15000.00" in exp_csv_res.content.decode("utf-8-sig")

    # 3. Ekspor mutasi stok CSV
    inv_csv_res = client.get(
        f"/api/v1/businesses/{business_id}/reports/export/inventory.csv",
        headers=owner_headers,
    )
    assert inv_csv_res.status_code == 200, inv_csv_res.text
    inv_csv_text = inv_csv_res.content.decode("utf-8-sig")
    assert "KSGA-01" in inv_csv_text
    assert "Penjualan" in inv_csv_text

    # 4. Validasi periode terbalik (400), isolasi tenant (404), & peran kasir (403)
    assert client.get(
        f"/api/v1/businesses/{business_id}/reports/export/sales.csv",
        headers=owner_headers,
        params={"start_date": "2026-05-10", "end_date": "2026-05-01"},
    ).status_code == 400

    assert client.get(
        f"/api/v1/businesses/{business_id}/reports/export/sales.csv",
        headers=other_owner_headers,
    ).status_code == 404

    assert client.get(
        f"/api/v1/businesses/{business_id}/reports/export/sales.csv",
        headers=cashier_headers,
    ).status_code == 403
