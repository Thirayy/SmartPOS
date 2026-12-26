import hashlib
import uuid
from datetime import date, datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.audit.service import record_audit, snapshot
from app.auth.dependencies import (
    BusinessAccess,
    authorize_business_access,
    get_business_access,
    get_current_user,
    require_roles,
)
from app.auth.models import User
from app.businesses.models import Business
from app.core.dates import utc_naive_bounds
from app.core.database import get_db
from app.members.models import ROLE_CASHIER
from app.products.models import InventoryMovement, Product, ProductOptionGroup, ProductOptionItem
from app.sales.models import Sale, SaleItem, SaleItemOption, SaleReturn, SaleReturnItem
from app.sales.schemas import (
    CheckoutRequest,
    PartialReturnRequest,
    SaleCancelRequest,
    SaleResponse,
)
from app.shifts.models import SHIFT_OPEN, Shift

router = APIRouter(
    prefix="/businesses/{business_id}/sales",
    tags=["Sales"],
    dependencies=[Depends(authorize_business_access)],
)

SALE_AUDIT_FIELDS = (
    "transaction_number",
    "order_type",
    "table_number",
    "subtotal",
    "tax_rate_snapshot",
    "tax_amount",
    "total_amount",
    "total_cost",
    "discount",
    "payment_method",
    "status",
)


def _build_transaction_number(business_id: int, idempotency_key: str) -> str:
    digest = hashlib.sha256(
        f"{business_id}:{idempotency_key}".encode("utf-8")
    ).hexdigest()
    return f"TRX-{digest[:12].upper()}"


def _find_sale_by_transaction_number(
    db: Session, business_id: int, transaction_number: str
) -> Optional[Sale]:
    return (
        db.query(Sale)
        .filter(
            Sale.business_id == business_id,
            Sale.transaction_number == transaction_number,
        )
        .first()
    )


@router.post("/checkout", response_model=SaleResponse)
def checkout(
    business_id: int,
    req: CheckoutRequest,
    business: Business = Depends(authorize_business_access),
    current_user: User = Depends(get_current_user),
    access: BusinessAccess = Depends(get_business_access),
    db: Session = Depends(get_db),
):
    if req.idempotency_key:
        transaction_number = _build_transaction_number(
            business_id, req.idempotency_key
        )
        existing_sale = _find_sale_by_transaction_number(
            db, business_id, transaction_number
        )
        if existing_sale:
            return existing_sale
    else:
        transaction_number = f"TRX-{uuid.uuid4().hex[:8].upper()}"

    if access.role == ROLE_CASHIER:
        active_shift = (
            db.query(Shift)
            .filter(
                Shift.business_id == business_id,
                Shift.cashier_user_id == current_user.id,
                Shift.status == SHIFT_OPEN,
            )
            .with_for_update()
            .first()
        )
        if active_shift is None:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Buka shift terlebih dahulu sebelum melakukan transaksi. "
                    "Isi kas awal di halaman Shift Kasir."
                ),
            )

    try:
        total_quantities: dict[int, int] = {}
        for item_req in req.items:
            total_quantities[item_req.product_id] = (
                total_quantities.get(item_req.product_id, 0) + item_req.quantity
            )

        product_ids = sorted(total_quantities)
        products = (
            db.query(Product)
            .filter(
                Product.id.in_(product_ids),
                Product.business_id == business_id,
            )
            .order_by(Product.id)
            .with_for_update()
            .all()
        )
        products_by_id = {product.id: product for product in products}

        if req.idempotency_key:
            existing_sale = _find_sale_by_transaction_number(
                db, business_id, transaction_number
            )
            if existing_sale:
                return existing_sale

        for product_id in product_ids:
            product = products_by_id.get(product_id)
            if not product:
                raise HTTPException(
                    status_code=404,
                    detail=f"Produk ID {product_id} tidak ditemukan",
                )
            if not product.is_active:
                raise HTTPException(
                    status_code=400,
                    detail=f"Produk '{product.name}' sudah tidak aktif",
                )
            if product.stock < total_quantities[product_id]:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"Stok produk '{product.name}' tidak mencukupi "
                        f"(Sisa: {product.stock})"
                    ),
                )

        option_groups = (
            db.query(ProductOptionGroup)
            .filter(
                ProductOptionGroup.product_id.in_(product_ids),
                ProductOptionGroup.business_id == business_id,
                ProductOptionGroup.is_active.is_(True),
            )
            .all()
        )
        groups_by_product: dict[int, list[ProductOptionGroup]] = {pid: [] for pid in product_ids}
        for group in option_groups:
            groups_by_product[group.product_id].append(group)

        items_subtotal = Decimal("0.00")
        total_cost = Decimal("0.00")
        sale_items_data = []

        for item_req in req.items:
            product = products_by_id[item_req.product_id]
            if len(item_req.option_item_ids) != len(set(item_req.option_item_ids)):
                raise HTTPException(
                    status_code=400,
                    detail=f"Pilihan opsi pada '{product.name}' tidak boleh duplikat",
                )

            product_groups = groups_by_product.get(product.id, [])
            active_items_by_id: dict[int, tuple[ProductOptionGroup, ProductOptionItem]] = {}
            for group in product_groups:
                for opt_item in group.items:
                    if opt_item.is_active:
                        active_items_by_id[opt_item.id] = (group, opt_item)

            selected_by_group: dict[int, list[ProductOptionItem]] = {g.id: [] for g in product_groups}
            selected_snapshots = []
            options_delta_total = Decimal("0.00")

            for opt_id in item_req.option_item_ids:
                pair = active_items_by_id.get(opt_id)
                if pair is None:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Opsi ID {opt_id} tidak valid atau tidak aktif untuk '{product.name}'",
                    )
                group, opt_item = pair
                selected_by_group[group.id].append(opt_item)
                options_delta_total += opt_item.price_delta
                selected_snapshots.append(
                    {
                        "option_item_id": opt_item.id,
                        "group_name_snapshot": group.name,
                        "option_name_snapshot": opt_item.name,
                        "price_delta_snapshot": opt_item.price_delta,
                    }
                )

            for group in product_groups:
                chosen_count = len(selected_by_group[group.id])
                if chosen_count < group.min_selections:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Pilih minimal {group.min_selections} opsi pada '{group.name}' untuk '{product.name}'",
                    )
                if chosen_count > group.max_selections:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Maksimal {group.max_selections} opsi pada '{group.name}' untuk '{product.name}'",
                    )

            unit_selling_price = product.selling_price + options_delta_total
            line_subtotal = unit_selling_price * item_req.quantity
            cost_subtotal = product.cost_price * item_req.quantity

            items_subtotal += line_subtotal
            total_cost += cost_subtotal

            sale_items_data.append(
                {
                    "product": product,
                    "quantity": item_req.quantity,
                    "base_unit_price": product.selling_price,
                    "unit_selling_price": unit_selling_price,
                    "unit_cost_price": product.cost_price,
                    "subtotal": line_subtotal,
                    "note": item_req.note,
                    "selected_snapshots": selected_snapshots,
                }
            )

        if req.discount > items_subtotal:
            raise HTTPException(
                status_code=400,
                detail="Diskon tidak boleh melebihi subtotal belanja",
            )

        taxable_amount = items_subtotal - req.discount
        if business.tax_enabled:
            tax_rate_snapshot = Decimal(str(business.tax_rate))
            tax_amount = (
                taxable_amount * tax_rate_snapshot / Decimal("100")
            ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        else:
            tax_rate_snapshot = Decimal("0.00")
            tax_amount = Decimal("0.00")

        final_amount = taxable_amount + tax_amount

        if req.amount_received < final_amount:
            raise HTTPException(
                status_code=400,
                detail="Nominal uang yang diterima kurang dari total belanja",
            )

        change_amount = req.amount_received - final_amount

        new_sale = Sale(
            business_id=business_id,
            transaction_number=transaction_number,
            order_type=req.order_type,
            table_number=req.table_number,
            subtotal=items_subtotal,
            tax_rate_snapshot=tax_rate_snapshot,
            tax_amount=tax_amount,
            total_amount=final_amount,
            total_cost=total_cost,
            discount=req.discount,
            payment_method=req.payment_method,
            amount_received=req.amount_received,
            change_amount=change_amount,
            status="COMPLETED",
            cashier_user_id=current_user.id,
        )
        db.add(new_sale)
        db.flush()

        for item_data in sale_items_data:
            prod = item_data["product"]
            sale_item = SaleItem(
                sale_id=new_sale.id,
                product_id=prod.id,
                quantity=item_data["quantity"],
                returned_quantity=0,
                base_unit_price=item_data["base_unit_price"],
                unit_selling_price=item_data["unit_selling_price"],
                unit_cost_price=item_data["unit_cost_price"],
                subtotal=item_data["subtotal"],
                note=item_data["note"],
            )
            db.add(sale_item)
            db.flush()

            for snap in item_data["selected_snapshots"]:
                db.add(
                    SaleItemOption(
                        sale_item_id=sale_item.id,
                        option_item_id=snap["option_item_id"],
                        group_name_snapshot=snap["group_name_snapshot"],
                        option_name_snapshot=snap["option_name_snapshot"],
                        price_delta_snapshot=snap["price_delta_snapshot"],
                    )
                )

        for product_id in product_ids:
            prod = products_by_id[product_id]
            deducted_qty = total_quantities[product_id]
            prod.stock -= deducted_qty
            db.add(
                InventoryMovement(
                    product_id=prod.id,
                    business_id=business_id,
                    movement_type="SALE",
                    quantity=deducted_qty,
                    reference_sale_id=new_sale.id,
                    user_id=current_user.id,
                    reason=f"POS Sale {transaction_number}",
                )
            )

        record_audit(
            db,
            business_id=business_id,
            user_id=current_user.id,
            action="CHECKOUT",
            entity_type="SALE",
            entity_id=new_sale.id,
            description=f"Transaksi {transaction_number}",
            after_data=snapshot(new_sale, SALE_AUDIT_FIELDS),
        )

        try:
            db.commit()
        except IntegrityError as error:
            db.rollback()
            if req.idempotency_key:
                existing_sale = _find_sale_by_transaction_number(
                    db, business_id, transaction_number
                )
                if existing_sale:
                    return existing_sale
            raise HTTPException(
                status_code=409,
                detail="Transaksi bentrok dengan permintaan lain. Silakan coba lagi.",
            ) from error

        db.refresh(new_sale)
        return new_sale

    except Exception as e:
        db.rollback()
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/", response_model=List[SaleResponse])
def get_sales_history(
    business_id: int,
    payment_method: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    cashier_user_id: int | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    if start_date and end_date and start_date > end_date:
        raise HTTPException(
            status_code=400,
            detail="Tanggal mulai tidak boleh setelah tanggal akhir.",
        )

    query = db.query(Sale).filter(Sale.business_id == business_id)

    if payment_method:
        query = query.filter(Sale.payment_method == payment_method.strip().upper())
    if status:
        query = query.filter(Sale.status == status.strip().upper())
    if cashier_user_id:
        query = query.filter(Sale.cashier_user_id == cashier_user_id)

    start_at, end_before = utc_naive_bounds(start_date, end_date)
    if start_at:
        query = query.filter(Sale.created_at >= start_at)
    if end_before:
        query = query.filter(Sale.created_at < end_before)

    return (
        query.order_by(desc(Sale.created_at), desc(Sale.id))
        .offset(offset)
        .limit(limit)
        .all()
    )


@router.get("/{sale_id}", response_model=SaleResponse)
def get_sale_detail(
    business_id: int,
    sale_id: int,
    db: Session = Depends(get_db),
):
    sale = (
        db.query(Sale)
        .filter(Sale.id == sale_id, Sale.business_id == business_id)
        .first()
    )
    if not sale:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan")
    return sale


def _cancel_or_return_sale(
    *,
    business_id: int,
    sale_id: int,
    payload: SaleCancelRequest,
    action: str,
    current_user: User,
    db: Session,
) -> Sale:
    sale = (
        db.query(Sale)
        .filter(Sale.id == sale_id, Sale.business_id == business_id)
        .with_for_update()
        .first()
    )
    if sale is None:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan")

    if sale.status == "CANCELLED":
        return sale

    if sale.status != "COMPLETED":
        raise HTTPException(
            status_code=400,
            detail="Hanya transaksi selesai yang dapat dibatalkan atau diretur",
        )

    if sale.returns:
        raise HTTPException(
            status_code=400,
            detail=(
                "Transaksi ini sudah memiliki retur sebagian dan tidak dapat "
                "dibatalkan penuh. Gunakan Retur Sebagian untuk mengembalikan sisa item."
            ),
        )

    before = snapshot(sale, SALE_AUDIT_FIELDS)
    sale_items = (
        db.query(SaleItem).filter(SaleItem.sale_id == sale.id).all()
    )
    product_ids = sorted({item.product_id for item in sale_items})
    products = (
        db.query(Product)
        .filter(
            Product.id.in_(product_ids),
            Product.business_id == business_id,
        )
        .order_by(Product.id)
        .with_for_update()
        .all()
    )
    products_by_id = {product.id: product for product in products}

    for item in sale_items:
        product = products_by_id.get(item.product_id)
        if product is None:
            continue
        product.stock += item.quantity
        db.add(
            InventoryMovement(
                product_id=product.id,
                business_id=business_id,
                movement_type="RETURN",
                quantity=item.quantity,
                reference_sale_id=sale.id,
                user_id=current_user.id,
                reason=f"{action.title()} {sale.transaction_number}: {payload.reason}",
            )
        )

    sale.status = "CANCELLED"
    sale.cancelled_at = datetime.utcnow()
    sale.cancelled_by_user_id = current_user.id
    sale.cancel_reason = payload.reason

    record_audit(
        db,
        business_id=business_id,
        user_id=current_user.id,
        action=action,
        entity_type="SALE",
        entity_id=sale.id,
        description=f"{action} {sale.transaction_number}: {payload.reason}",
        before_data=before,
        after_data=snapshot(sale, SALE_AUDIT_FIELDS),
    )
    db.commit()
    db.refresh(sale)
    return sale


@router.post(
    "/{sale_id}/cancel",
    response_model=SaleResponse,
    dependencies=[Depends(require_roles("OWNER", "MANAGER"))],
)
def cancel_sale(
    business_id: int,
    sale_id: int,
    payload: SaleCancelRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _cancel_or_return_sale(
        business_id=business_id,
        sale_id=sale_id,
        payload=payload,
        action="CANCEL",
        current_user=current_user,
        db=db,
    )


@router.post(
    "/{sale_id}/return",
    response_model=SaleResponse,
    dependencies=[Depends(require_roles("OWNER", "MANAGER"))],
)
def return_sale(
    business_id: int,
    sale_id: int,
    payload: SaleCancelRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _cancel_or_return_sale(
        business_id=business_id,
        sale_id=sale_id,
        payload=payload,
        action="RETURN",
        current_user=current_user,
        db=db,
    )


@router.post(
    "/{sale_id}/partial-return",
    response_model=SaleResponse,
    dependencies=[Depends(require_roles("OWNER", "MANAGER"))],
)
def partial_return_sale(
    business_id: int,
    sale_id: int,
    payload: PartialReturnRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sale = (
        db.query(Sale)
        .filter(Sale.id == sale_id, Sale.business_id == business_id)
        .with_for_update()
        .first()
    )
    if sale is None:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan")

    if sale.status != "COMPLETED":
        raise HTTPException(
            status_code=400,
            detail="Hanya transaksi selesai yang dapat diretur sebagian",
        )

    requested_by_item_id: dict[int, int] = {}
    for req_item in payload.items:
        if req_item.sale_item_id in requested_by_item_id:
            raise HTTPException(
                status_code=400,
                detail="Item yang diretur dalam satu permintaan tidak boleh duplikat",
            )
        requested_by_item_id[req_item.sale_item_id] = req_item.quantity

    sale_items = (
        db.query(SaleItem)
        .filter(SaleItem.sale_id == sale.id)
        .order_by(SaleItem.id)
        .with_for_update()
        .all()
    )
    sale_items_by_id = {item.id: item for item in sale_items}

    matched_items: list[tuple[SaleItem, int]] = []
    for sale_item_id, req_qty in requested_by_item_id.items():
        sale_item = sale_items_by_id.get(sale_item_id)
        if sale_item is None:
            raise HTTPException(
                status_code=400,
                detail=f"Item transaksi ID {sale_item_id} tidak ditemukan pada struk ini",
            )
        remaining = sale_item.remaining_quantity
        if remaining <= 0:
            raise HTTPException(
                status_code=400,
                detail=f"Item '{sale_item.product_name}' sudah diretur seluruhnya",
            )
        if req_qty > remaining:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Jumlah retur untuk '{sale_item.product_name}' melebihi sisa "
                    f"yang dapat diretur (Sisa: {remaining})"
                ),
            )
        matched_items.append((sale_item, req_qty))

    before = {
        **snapshot(sale, SALE_AUDIT_FIELDS),
        "returned_amount": str(sale.returned_amount),
    }

    orig_subtotal = (
        Decimal(str(sale.subtotal))
        if sale.subtotal is not None
        else sum((Decimal(str(it.subtotal)) for it in sale_items), Decimal("0.00"))
    )
    orig_discount = Decimal(str(sale.discount or 0))
    orig_tax = Decimal(str(sale.tax_amount or 0))
    orig_total = Decimal(str(sale.total_amount or 0))
    tax_rate = Decimal(str(sale.tax_rate_snapshot or 0))

    returned_subtotal = Decimal("0.00")
    refunded_cost = Decimal("0.00")
    for sale_item, req_qty in matched_items:
        unit_sell = Decimal(str(sale_item.unit_selling_price))
        unit_cost = Decimal(str(sale_item.unit_cost_price))
        returned_subtotal += unit_sell * req_qty
        refunded_cost += unit_cost * req_qty

    existing_returns = list(sale.returns)
    already_refunded_discount = sum(
        (Decimal(str(r.refunded_discount or 0)) for r in existing_returns),
        Decimal("0.00"),
    )
    already_refunded_tax = sum(
        (Decimal(str(r.refunded_tax or 0)) for r in existing_returns),
        Decimal("0.00"),
    )
    already_refunded_amount = sum(
        (Decimal(str(r.refund_amount or 0)) for r in existing_returns),
        Decimal("0.00"),
    )

    all_items_fully_returned = all(
        (it.returned_quantity + requested_by_item_id.get(it.id, 0)) == it.quantity
        for it in sale_items
    )

    if all_items_fully_returned:
        refunded_discount = max(Decimal("0.00"), orig_discount - already_refunded_discount)
        refunded_tax = max(Decimal("0.00"), orig_tax - already_refunded_tax)
        refund_amount = max(Decimal("0.00"), orig_total - already_refunded_amount)
    else:
        if orig_subtotal > Decimal("0.00") and orig_discount > Decimal("0.00"):
            raw_disc = (orig_discount * returned_subtotal / orig_subtotal).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            max_disc = max(Decimal("0.00"), orig_discount - already_refunded_discount)
            refunded_discount = min(raw_disc, max_disc)
        else:
            refunded_discount = Decimal("0.00")

        refunded_taxable = returned_subtotal - refunded_discount
        if tax_rate > Decimal("0.00") and orig_tax > Decimal("0.00"):
            raw_tax = (refunded_taxable * tax_rate / Decimal("100")).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            max_tax = max(Decimal("0.00"), orig_tax - already_refunded_tax)
            refunded_tax = min(raw_tax, max_tax)
        else:
            refunded_tax = Decimal("0.00")

        refund_amount = refunded_taxable + refunded_tax

    product_ids = sorted({sale_item.product_id for sale_item, _ in matched_items})
    products = (
        db.query(Product)
        .filter(
            Product.id.in_(product_ids),
            Product.business_id == business_id,
        )
        .order_by(Product.id)
        .with_for_update()
        .all()
    )
    products_by_id = {product.id: product for product in products}

    return_number = f"RTR-{uuid.uuid4().hex[:8].upper()}"
    sale_return = SaleReturn(
        sale_id=sale.id,
        business_id=business_id,
        return_number=return_number,
        returned_subtotal=returned_subtotal,
        refunded_discount=refunded_discount,
        refunded_tax=refunded_tax,
        refund_amount=refund_amount,
        refunded_cost=refunded_cost,
        reason=payload.reason,
        created_by_user_id=current_user.id,
    )
    db.add(sale_return)
    db.flush()

    for sale_item, req_qty in matched_items:
        unit_sell = Decimal(str(sale_item.unit_selling_price))
        unit_cost = Decimal(str(sale_item.unit_cost_price))
        line_sub = unit_sell * req_qty

        sale_item.returned_quantity += req_qty
        db.add(
            SaleReturnItem(
                sale_return_id=sale_return.id,
                sale_item_id=sale_item.id,
                product_id=sale_item.product_id,
                quantity=req_qty,
                unit_selling_price=unit_sell,
                unit_cost_price=unit_cost,
                subtotal=line_sub,
            )
        )

        product = products_by_id.get(sale_item.product_id)
        if product is not None:
            product.stock += req_qty
            db.add(
                InventoryMovement(
                    product_id=product.id,
                    business_id=business_id,
                    movement_type="RETURN",
                    quantity=req_qty,
                    reference_sale_id=sale.id,
                    user_id=current_user.id,
                    reason=f"Partial Return {sale.transaction_number} ({return_number}): {payload.reason}",
                )
            )

    db.flush()
    db.refresh(sale)

    prev_returned_amount = Decimal(str(before.get("returned_amount") or "0.00"))
    prev_net_total = Decimal(str(sale.total_amount)) - prev_returned_amount
    new_net_total = Decimal(str(sale.total_amount)) - Decimal(str(sale.returned_amount))
    returned_items_summary = ", ".join(
        f"{sale_item.product_name} x{req_qty}" for sale_item, req_qty in matched_items
    )

    clean_before = {
        "returned_items": "-",
        "returned_amount": str(prev_returned_amount),
        "net_total": str(prev_net_total),
    }
    clean_after = {
        "return_number": return_number,
        "returned_items": returned_items_summary,
        "refund_amount": str(refund_amount),
        "returned_amount": str(sale.returned_amount),
        "net_total": str(new_net_total),
        "reason": payload.reason,
    }
    record_audit(
        db,
        business_id=business_id,
        user_id=current_user.id,
        action="PARTIAL_RETURN",
        entity_type="SALE",
        entity_id=sale.id,
        description=f"Retur sebagian transaksi {sale.transaction_number} (No. Retur: {return_number}) — Alasan: {payload.reason}",
        before_data=clean_before,
        after_data=clean_after,
    )

    db.commit()
    db.refresh(sale)
    return sale
