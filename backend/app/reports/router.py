import csv
import io
from datetime import date, datetime, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import desc, func
from sqlalchemy.orm import Session, selectinload

from app.auth.dependencies import authorize_business_access, require_roles
from app.auth.models import User
from app.core.config import settings
from app.core.database import get_db
from app.core.dates import utc_naive_bounds
from app.expenses.models import Expense
from app.products.models import InventoryMovement, Product
from app.sales.models import Sale, SaleItem, SaleReturn

router = APIRouter(
    prefix="/businesses/{business_id}/reports",
    tags=["Reports"],
    dependencies=[
        Depends(authorize_business_access),
        Depends(require_roles("OWNER", "MANAGER")),
    ],
)

ORDER_TYPE_LABELS = {
    "DINE_IN": "Dine-in",
    "TAKEAWAY": "Takeaway",
    "DELIVERY": "Delivery",
}

PAYMENT_METHOD_LABELS = {
    "CASH": "Tunai",
    "TRANSFER": "Transfer",
    "QRIS": "QRIS",
}

EXPENSE_CATEGORY_LABELS = {
    "RENT": "Sewa tempat",
    "UTILITIES": "Listrik, air & internet",
    "SUPPLIES": "Perlengkapan",
    "OTHER": "Lainnya",
}

MOVEMENT_TYPE_LABELS = {
    "STOCK_IN": "Stok Masuk",
    "STOCK_OUT": "Stok Keluar",
    "SALE": "Penjualan",
    "RETURN": "Retur Penjualan",
    "ADJUSTMENT": "Penyesuaian",
}


def _validate_period(start_date: date | None, end_date: date | None) -> None:
    if start_date and end_date and start_date > end_date:
        raise HTTPException(
            status_code=400,
            detail="Tanggal mulai tidak boleh setelah tanggal akhir.",
        )


def _apply_sale_period(query, start_date: date | None, end_date: date | None):
    start_at, end_before = utc_naive_bounds(start_date, end_date)
    if start_at:
        query = query.filter(Sale.created_at >= start_at)
    if end_before:
        query = query.filter(Sale.created_at < end_before)
    return query


def _apply_expense_period(query, start_date: date | None, end_date: date | None):
    if start_date:
        query = query.filter(Expense.date >= start_date)
    if end_date:
        query = query.filter(Expense.date <= end_date)
    return query


def _apply_movement_period(query, start_date: date | None, end_date: date | None):
    start_at, end_before = utc_naive_bounds(start_date, end_date)
    if start_at:
        query = query.filter(InventoryMovement.created_at >= start_at)
    if end_before:
        query = query.filter(InventoryMovement.created_at < end_before)
    return query


def _format_local_datetime(dt: datetime | None) -> str:
    if not dt:
        return ""
    local_tz = ZoneInfo(settings.APP_TIMEZONE)
    aware_utc = dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
    return aware_utc.astimezone(local_tz).strftime("%Y-%m-%d %H:%M:%S")


def _period_suffix(start_date: date | None, end_date: date | None) -> str:
    if start_date and end_date:
        return f"{start_date.isoformat()}_sd_{end_date.isoformat()}"
    if start_date:
        return f"mulai_{start_date.isoformat()}"
    if end_date:
        return f"sampai_{end_date.isoformat()}"
    return "semua_periode"


def _csv_stream_response(rows: list[list[object]], filename: str) -> StreamingResponse:
    buffer = io.StringIO()
    buffer.write("\ufeff")
    writer = csv.writer(buffer)
    for row in rows:
        writer.writerow(row)
    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
        },
    )


@router.get("/dashboard")
def get_dashboard_report(
    business_id: int,
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
):
    _validate_period(start_date, end_date)

    sales_query = db.query(
        func.coalesce(func.sum(Sale.total_amount), Decimal("0.00")).label("gross_sales"),
        func.coalesce(func.sum(Sale.tax_amount), Decimal("0.00")).label("tax"),
        func.coalesce(func.sum(Sale.total_cost), Decimal("0.00")).label("cogs"),
        func.coalesce(func.count(Sale.id), 0).label("tx_count"),
    ).filter(
        Sale.business_id == business_id,
        Sale.status == "COMPLETED",
    )
    sales_agg = _apply_sale_period(sales_query, start_date, end_date).first()

    returns_query = (
        db.query(
            func.coalesce(func.sum(SaleReturn.refund_amount), Decimal("0.00")).label("refund_amount"),
            func.coalesce(func.sum(SaleReturn.refunded_tax), Decimal("0.00")).label("refunded_tax"),
            func.coalesce(func.sum(SaleReturn.refunded_cost), Decimal("0.00")).label("refunded_cost"),
        )
        .join(Sale, Sale.id == SaleReturn.sale_id)
        .filter(
            Sale.business_id == business_id,
            Sale.status == "COMPLETED",
        )
    )
    returns_agg = _apply_sale_period(returns_query, start_date, end_date).first()

    gross_sales = max(Decimal("0.00"), sales_agg.gross_sales - returns_agg.refund_amount)
    total_tax = max(Decimal("0.00"), sales_agg.tax - returns_agg.refunded_tax)
    total_omzet = gross_sales - total_tax
    total_cogs = max(Decimal("0.00"), sales_agg.cogs - returns_agg.refunded_cost)
    total_transactions = sales_agg.tx_count
    estimated_gross_profit = total_omzet - total_cogs

    expenses_query = db.query(
        func.coalesce(func.sum(Expense.amount), Decimal("0.00")).label("total_exp")
    ).filter(Expense.business_id == business_id)
    expenses_agg = _apply_expense_period(
        expenses_query, start_date, end_date
    ).first()
    total_expenses = expenses_agg.total_exp

    estimated_operating_result = estimated_gross_profit - total_expenses

    net_qty_expr = SaleItem.quantity - SaleItem.returned_quantity
    best_sellers_query = (
        db.query(
            Product.name,
            func.sum(net_qty_expr).label("total_qty"),
        )
        .join(SaleItem, SaleItem.product_id == Product.id)
        .join(Sale, Sale.id == SaleItem.sale_id)
        .filter(
            Sale.business_id == business_id,
            Sale.status == "COMPLETED",
            net_qty_expr > 0,
        )
    )
    best_sellers_query = _apply_sale_period(
        best_sellers_query, start_date, end_date
    )
    best_sellers_query = (
        best_sellers_query.group_by(Product.name)
        .order_by(desc("total_qty"))
        .limit(5)
        .all()
    )

    best_sellers = [
        {"product_name": row.name, "total_sold": int(row.total_qty)}
        for row in best_sellers_query
    ]

    return {
        "total_omzet": float(total_omzet),
        "gross_sales": float(gross_sales),
        "total_tax": float(total_tax),
        "total_transactions": int(total_transactions),
        "total_cogs": float(total_cogs),
        "estimated_gross_profit": float(estimated_gross_profit),
        "total_expenses": float(total_expenses),
        "estimated_operating_result": float(estimated_operating_result),
        "best_sellers": best_sellers,
        "start_date": start_date.isoformat() if start_date else None,
        "end_date": end_date.isoformat() if end_date else None,
    }


@router.get("/export/sales.csv")
def export_sales_csv(
    business_id: int,
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    payment_method: str | None = Query(default=None),
    status: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    _validate_period(start_date, end_date)

    query = (
        db.query(Sale)
        .options(
            selectinload(Sale.cashier),
            selectinload(Sale.returns),
            selectinload(Sale.items).selectinload(SaleItem.product),
            selectinload(Sale.items).selectinload(SaleItem.selected_options),
        )
        .filter(Sale.business_id == business_id)
    )
    query = _apply_sale_period(query, start_date, end_date)

    if payment_method and payment_method != "ALL":
        query = query.filter(Sale.payment_method == payment_method.upper())
    if status and status != "ALL":
        query = query.filter(Sale.status == status.upper())

    sales = query.order_by(Sale.created_at.desc(), Sale.id.desc()).all()

    rows: list[list[object]] = [
        [
            "No Transaksi",
            "Waktu",
            "Tipe Order",
            "Meja / Antrean",
            "Kasir",
            "Metode Bayar",
            "Status",
            "Rincian Item",
            "Subtotal",
            "Diskon",
            "Pajak",
            "Omzet Bersih",
            "Total Tagihan",
            "HPP",
            "Laba Kotor",
            "Uang Diterima",
            "Kembalian",
            "Alasan Batal",
        ]
    ]

    for sale in sales:
        item_summaries: list[str] = []
        for item in sale.items:
            opts = [opt.option_name_snapshot for opt in item.selected_options]
            opt_part = f" ({', '.join(opts)})" if opts else ""
            ret_part = f" [Retur: {item.returned_quantity}]" if item.returned_quantity > 0 else ""
            note_part = f" [Catatan: {item.note}]" if item.note else ""
            item_summaries.append(
                f"{item.product_name}{opt_part} x{item.quantity}{ret_part}{note_part}"
            )

        refunded_total = sum((Decimal(r.refund_amount or 0) for r in sale.returns), Decimal("0.00"))
        refunded_discount = sum((Decimal(r.refunded_discount or 0) for r in sale.returns), Decimal("0.00"))
        refunded_tax = sum((Decimal(r.refunded_tax or 0) for r in sale.returns), Decimal("0.00"))
        refunded_cost = sum((Decimal(r.refunded_cost or 0) for r in sale.returns), Decimal("0.00"))

        total_amount = max(Decimal("0.00"), Decimal(sale.total_amount or 0) - refunded_total)
        tax_amount = max(Decimal("0.00"), Decimal(sale.tax_amount or 0) - refunded_tax)
        discount_amount = max(Decimal("0.00"), Decimal(sale.discount or 0) - refunded_discount)
        raw_subtotal = (
            Decimal(sale.subtotal)
            if sale.subtotal is not None
            else Decimal(sale.total_amount or 0) + Decimal(sale.discount or 0) - Decimal(sale.tax_amount or 0)
        )
        returned_sub = sum((Decimal(r.returned_subtotal or 0) for r in sale.returns), Decimal("0.00"))
        subtotal_amount = max(Decimal("0.00"), raw_subtotal - returned_sub)
        net_omzet = total_amount - tax_amount
        total_cost = max(Decimal("0.00"), Decimal(sale.total_cost or 0) - refunded_cost)
        gross_profit = net_omzet - total_cost

        if sale.status == "CANCELLED":
            status_label = "Dibatalkan"
        elif refunded_total > Decimal("0.00"):
            status_label = "Retur Sebagian" if total_amount > Decimal("0.00") else "Diretur Penuh"
        else:
            status_label = "Selesai"

        rows.append(
            [
                sale.transaction_number,
                _format_local_datetime(sale.created_at),
                ORDER_TYPE_LABELS.get(sale.order_type or "DINE_IN", sale.order_type or ""),
                sale.table_number or "",
                sale.cashier_name or f"User #{sale.cashier_user_id}",
                PAYMENT_METHOD_LABELS.get(sale.payment_method, sale.payment_method),
                status_label,
                "; ".join(item_summaries),
                f"{subtotal_amount:.2f}",
                f"{discount_amount:.2f}",
                f"{tax_amount:.2f}",
                f"{net_omzet:.2f}",
                f"{total_amount:.2f}",
                f"{total_cost:.2f}",
                f"{gross_profit:.2f}",
                f"{Decimal(sale.amount_received or 0):.2f}",
                f"{Decimal(sale.change_amount or 0):.2f}",
                sale.cancel_reason or "",
            ]
        )

    filename = f"laporan-penjualan-{_period_suffix(start_date, end_date)}.csv"
    return _csv_stream_response(rows, filename)


@router.get("/export/expenses.csv")
def export_expenses_csv(
    business_id: int,
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
):
    _validate_period(start_date, end_date)

    query = db.query(Expense).filter(Expense.business_id == business_id)
    query = _apply_expense_period(query, start_date, end_date)
    expenses = query.order_by(Expense.date.desc(), Expense.id.desc()).all()

    rows: list[list[object]] = [
        ["Tanggal", "Kategori", "Deskripsi", "Nominal"]
    ]
    for exp in expenses:
        rows.append(
            [
                exp.date.isoformat() if exp.date else "",
                EXPENSE_CATEGORY_LABELS.get(exp.category, exp.category),
                exp.description or "",
                f"{Decimal(exp.amount or 0):.2f}",
            ]
        )

    filename = f"laporan-pengeluaran-{_period_suffix(start_date, end_date)}.csv"
    return _csv_stream_response(rows, filename)


@router.get("/export/inventory.csv")
def export_inventory_csv(
    business_id: int,
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
):
    _validate_period(start_date, end_date)

    query = (
        db.query(InventoryMovement, Product.name, Product.sku, User.full_name)
        .join(Product, Product.id == InventoryMovement.product_id)
        .outerjoin(User, User.id == InventoryMovement.user_id)
        .filter(InventoryMovement.business_id == business_id)
    )
    query = _apply_movement_period(query, start_date, end_date)
    records = query.order_by(
        InventoryMovement.created_at.desc(), InventoryMovement.id.desc()
    ).all()

    rows: list[list[object]] = [
        [
            "Waktu",
            "Produk",
            "SKU",
            "Jenis Mutasi",
            "Perubahan Stok",
            "Alasan",
            "ID Transaksi",
            "Oleh",
        ]
    ]
    for movement, product_name, product_sku, actor_name in records:
        rows.append(
            [
                _format_local_datetime(movement.created_at),
                product_name,
                product_sku or "",
                MOVEMENT_TYPE_LABELS.get(
                    movement.movement_type, movement.movement_type
                ),
                movement.quantity,
                movement.reason or "",
                movement.reference_sale_id or "",
                actor_name or "",
            ]
        )

    filename = f"laporan-mutasi-stok-{_period_suffix(start_date, end_date)}.csv"
    return _csv_stream_response(rows, filename)
