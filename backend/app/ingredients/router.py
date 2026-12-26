from decimal import Decimal, ROUND_HALF_UP
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.audit.service import record_audit, snapshot
from app.auth.dependencies import (
    authorize_business_access,
    get_current_user,
    require_roles,
)
from app.auth.models import User
from app.core.database import get_db
from app.ingredients.models import (
    Ingredient,
    IngredientMovement,
    ProductRecipeItem,
)
from app.ingredients.schemas import (
    IngredientAdjustRequest,
    IngredientCreate,
    IngredientMovementResponse,
    IngredientResponse,
    IngredientUpdate,
    ProductRecipeResponse,
    ProductRecipeUpdateRequest,
    RecipeItemResponse,
)
from app.products.models import Product

router = APIRouter(
    prefix="/businesses/{business_id}/ingredients",
    tags=["Ingredients"],
    dependencies=[Depends(authorize_business_access)],
)

recipe_router = APIRouter(
    prefix="/businesses/{business_id}/products",
    tags=["Product Recipes"],
    dependencies=[Depends(authorize_business_access)],
)

INGREDIENT_AUDIT_FIELDS = (
    "name",
    "sku",
    "unit",
    "current_stock",
    "low_stock_threshold",
    "unit_cost",
    "is_active",
)


@router.get("/", response_model=list[IngredientResponse])
def list_ingredients(
    business_id: int,
    include_inactive: bool = Query(default=False),
    low_stock_only: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    query = db.query(Ingredient).filter(Ingredient.business_id == business_id)
    if not include_inactive:
        query = query.filter(Ingredient.is_active.is_(True))
    if low_stock_only:
        query = query.filter(
            Ingredient.current_stock <= Ingredient.low_stock_threshold
        )
    return query.order_by(Ingredient.name.asc(), Ingredient.id.asc()).all()


@router.post(
    "/",
    response_model=IngredientResponse,
    dependencies=[Depends(require_roles("OWNER", "MANAGER"))],
)
def create_ingredient(
    business_id: int,
    payload: IngredientCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ingredient = Ingredient(
        business_id=business_id,
        name=payload.name.strip(),
        sku=payload.sku.strip() if payload.sku and payload.sku.strip() else None,
        unit=payload.unit.strip(),
        current_stock=payload.current_stock,
        low_stock_threshold=payload.low_stock_threshold,
        unit_cost=payload.unit_cost,
        is_active=True,
    )
    db.add(ingredient)
    db.flush()

    if payload.current_stock > Decimal("0"):
        db.add(
            IngredientMovement(
                ingredient_id=ingredient.id,
                business_id=business_id,
                movement_type="STOCK_IN",
                quantity=payload.current_stock,
                unit_cost_snapshot=payload.unit_cost,
                reason="Stok awal bahan baku",
                user_id=current_user.id,
            )
        )

    record_audit(
        db,
        business_id=business_id,
        user_id=current_user.id,
        action="CREATE",
        entity_type="INGREDIENT",
        entity_id=ingredient.id,
        description=f"Menambahkan bahan baku {ingredient.name}",
        after_data=snapshot(ingredient, INGREDIENT_AUDIT_FIELDS),
    )
    db.commit()
    db.refresh(ingredient)
    return ingredient


@router.patch(
    "/{ingredient_id}",
    response_model=IngredientResponse,
    dependencies=[Depends(require_roles("OWNER", "MANAGER"))],
)
def update_ingredient(
    business_id: int,
    ingredient_id: int,
    payload: IngredientUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ingredient = (
        db.query(Ingredient)
        .filter(
            Ingredient.id == ingredient_id,
            Ingredient.business_id == business_id,
        )
        .first()
    )
    if ingredient is None:
        raise HTTPException(status_code=404, detail="Bahan baku tidak ditemukan")

    before = snapshot(ingredient, INGREDIENT_AUDIT_FIELDS)
    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        if field in ("name", "unit") and isinstance(value, str):
            value = value.strip()
        elif field == "sku" and isinstance(value, str):
            value = value.strip() or None
        setattr(ingredient, field, value)

    record_audit(
        db,
        business_id=business_id,
        user_id=current_user.id,
        action="UPDATE",
        entity_type="INGREDIENT",
        entity_id=ingredient.id,
        description=f"Mengubah bahan baku {ingredient.name}",
        before_data=before,
        after_data=snapshot(ingredient, INGREDIENT_AUDIT_FIELDS),
    )
    db.commit()
    db.refresh(ingredient)
    return ingredient


@router.delete(
    "/{ingredient_id}",
    response_model=IngredientResponse,
    dependencies=[Depends(require_roles("OWNER", "MANAGER"))],
)
def deactivate_ingredient(
    business_id: int,
    ingredient_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ingredient = (
        db.query(Ingredient)
        .filter(
            Ingredient.id == ingredient_id,
            Ingredient.business_id == business_id,
        )
        .first()
    )
    if ingredient is None:
        raise HTTPException(status_code=404, detail="Bahan baku tidak ditemukan")
    if not ingredient.is_active:
        return ingredient

    before = snapshot(ingredient, INGREDIENT_AUDIT_FIELDS)
    ingredient.is_active = False
    record_audit(
        db,
        business_id=business_id,
        user_id=current_user.id,
        action="DEACTIVATE",
        entity_type="INGREDIENT",
        entity_id=ingredient.id,
        description=f"Menonaktifkan bahan baku {ingredient.name}",
        before_data=before,
        after_data=snapshot(ingredient, INGREDIENT_AUDIT_FIELDS),
    )
    db.commit()
    db.refresh(ingredient)
    return ingredient


@router.post(
    "/{ingredient_id}/adjust",
    response_model=IngredientResponse,
    dependencies=[Depends(require_roles("OWNER", "MANAGER"))],
)
def adjust_ingredient_stock(
    business_id: int,
    ingredient_id: int,
    payload: IngredientAdjustRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ingredient = (
        db.query(Ingredient)
        .filter(
            Ingredient.id == ingredient_id,
            Ingredient.business_id == business_id,
        )
        .with_for_update()
        .first()
    )
    if ingredient is None:
        raise HTTPException(status_code=404, detail="Bahan baku tidak ditemukan")

    before = snapshot(ingredient, INGREDIENT_AUDIT_FIELDS)
    current = Decimal(str(ingredient.current_stock))

    if payload.movement_type == "STOCK_IN":
        ingredient.current_stock = current + payload.quantity
        if payload.unit_cost is not None:
            ingredient.unit_cost = payload.unit_cost
    else:
        if current < payload.quantity:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Stok '{ingredient.name}' tidak mencukupi "
                    f"(Sisa: {current} {ingredient.unit})"
                ),
            )
        ingredient.current_stock = current - payload.quantity

    cost_snap = (
        payload.unit_cost
        if payload.movement_type == "STOCK_IN" and payload.unit_cost is not None
        else ingredient.unit_cost
    )

    db.add(
        IngredientMovement(
            ingredient_id=ingredient.id,
            business_id=business_id,
            movement_type=payload.movement_type,
            quantity=payload.quantity,
            unit_cost_snapshot=cost_snap,
            reason=payload.reason.strip(),
            user_id=current_user.id,
        )
    )
    record_audit(
        db,
        business_id=business_id,
        user_id=current_user.id,
        action="WASTE" if payload.movement_type == "WASTE" else "INGREDIENT_ADJUST",
        entity_type="INGREDIENT",
        entity_id=ingredient.id,
        description=f"Mutasi bahan {ingredient.name} ({payload.movement_type}): {payload.reason.strip()}",
        before_data=before,
        after_data=snapshot(ingredient, INGREDIENT_AUDIT_FIELDS),
    )
    db.commit()
    db.refresh(ingredient)
    return ingredient


@router.get("/movements", response_model=list[IngredientMovementResponse])
def list_ingredient_movements(
    business_id: int,
    ingredient_id: Optional[int] = Query(default=None),
    movement_type: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=300),
    db: Session = Depends(get_db),
):
    query = (
        db.query(IngredientMovement, Ingredient.name, Ingredient.unit)
        .join(Ingredient, IngredientMovement.ingredient_id == Ingredient.id)
        .filter(IngredientMovement.business_id == business_id)
    )
    if ingredient_id is not None:
        query = query.filter(IngredientMovement.ingredient_id == ingredient_id)
    if movement_type:
        query = query.filter(
            IngredientMovement.movement_type == movement_type.strip().upper()
        )

    rows = (
        query.order_by(
            desc(IngredientMovement.created_at), desc(IngredientMovement.id)
        )
        .limit(limit)
        .all()
    )
    return [
        IngredientMovementResponse(
            id=mov.id,
            ingredient_id=mov.ingredient_id,
            ingredient_name=ing_name,
            ingredient_unit=ing_unit,
            movement_type=mov.movement_type,
            quantity=mov.quantity,
            unit_cost_snapshot=mov.unit_cost_snapshot,
            reason=mov.reason,
            reference_sale_id=mov.reference_sale_id,
            user_id=mov.user_id,
            created_at=mov.created_at,
        )
        for mov, ing_name, ing_unit in rows
    ]


def _serialize_product_recipe(db: Session, product: Product) -> ProductRecipeResponse:
    rows = (
        db.query(ProductRecipeItem, Ingredient)
        .join(Ingredient, ProductRecipeItem.ingredient_id == Ingredient.id)
        .filter(
            ProductRecipeItem.product_id == product.id,
            ProductRecipeItem.business_id == product.business_id,
        )
        .order_by(Ingredient.name.asc(), ProductRecipeItem.id.asc())
        .all()
    )

    items: list[RecipeItemResponse] = []
    estimated_total = Decimal("0.00")

    for recipe_item, ingredient in rows:
        qty = Decimal(str(recipe_item.quantity_required))
        cost = Decimal(str(ingredient.unit_cost))
        line_cost = (qty * cost).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        estimated_total += line_cost
        items.append(
            RecipeItemResponse(
                id=recipe_item.id,
                ingredient_id=ingredient.id,
                ingredient_name=ingredient.name,
                ingredient_unit=ingredient.unit,
                ingredient_unit_cost=cost,
                ingredient_current_stock=Decimal(str(ingredient.current_stock)),
                quantity_required=qty,
                line_cost=line_cost,
            )
        )

    return ProductRecipeResponse(
        product_id=product.id,
        product_name=product.name,
        product_cost_price=Decimal(str(product.cost_price)),
        estimated_recipe_cost=estimated_total,
        items=items,
    )


@recipe_router.get("/{product_id}/recipe", response_model=ProductRecipeResponse)
def get_product_recipe(
    business_id: int,
    product_id: int,
    db: Session = Depends(get_db),
):
    product = (
        db.query(Product)
        .filter(Product.id == product_id, Product.business_id == business_id)
        .first()
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    return _serialize_product_recipe(db, product)


@recipe_router.put(
    "/{product_id}/recipe",
    response_model=ProductRecipeResponse,
    dependencies=[Depends(require_roles("OWNER", "MANAGER"))],
)
def replace_product_recipe(
    business_id: int,
    product_id: int,
    payload: ProductRecipeUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    product = (
        db.query(Product)
        .filter(Product.id == product_id, Product.business_id == business_id)
        .first()
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")

    ingredient_ids = [item.ingredient_id for item in payload.items]
    if len(ingredient_ids) != len(set(ingredient_ids)):
        raise HTTPException(
            status_code=400,
            detail="Bahan baku yang sama tidak boleh ditambahkan lebih dari sekali dalam satu resep.",
        )

    if ingredient_ids:
        ingredients = (
            db.query(Ingredient)
            .filter(
                Ingredient.id.in_(ingredient_ids),
                Ingredient.business_id == business_id,
                Ingredient.is_active.is_(True),
            )
            .all()
        )
        if len(ingredients) != len(ingredient_ids):
            raise HTTPException(
                status_code=400,
                detail="Salah satu bahan baku tidak ditemukan atau sudah tidak aktif.",
            )

    db.query(ProductRecipeItem).filter(
        ProductRecipeItem.product_id == product.id,
        ProductRecipeItem.business_id == business_id,
    ).delete(synchronize_session=False)

    for item in payload.items:
        db.add(
            ProductRecipeItem(
                business_id=business_id,
                product_id=product.id,
                ingredient_id=item.ingredient_id,
                quantity_required=item.quantity_required,
            )
        )

    record_audit(
        db,
        business_id=business_id,
        user_id=current_user.id,
        action="RECIPE_UPDATE",
        entity_type="PRODUCT",
        entity_id=product.id,
        description=f"Memperbarui resep bahan baku untuk {product.name} ({len(payload.items)} bahan)",
    )
    db.commit()
    return _serialize_product_recipe(db, product)
