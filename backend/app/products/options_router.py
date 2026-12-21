from decimal import Decimal
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy.orm import Session

from app.audit.service import record_audit
from app.auth.dependencies import authorize_business_access, get_current_user, require_roles
from app.auth.models import User
from app.core.database import get_db
from app.products.models import Product, ProductOptionGroup, ProductOptionItem

router = APIRouter(
    prefix="/businesses/{business_id}/products/{product_id}/options",
    tags=["Product Options"],
    dependencies=[Depends(authorize_business_access)],
)


class OptionItemPayload(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    price_delta: Decimal = Field(default=Decimal("0.00"), ge=0)
    sort_order: int = Field(default=0, ge=0)
    is_active: bool = True

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Nama pilihan tidak boleh kosong")
        return cleaned


class OptionGroupPayload(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    is_required: bool = False
    min_selections: int = Field(default=0, ge=0)
    max_selections: int = Field(default=1, ge=1)
    sort_order: int = Field(default=0, ge=0)
    is_active: bool = True
    items: List[OptionItemPayload] = Field(min_length=1)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Nama grup opsi tidak boleh kosong")
        return cleaned

    @model_validator(mode="after")
    def validate_selection_bounds(self) -> "OptionGroupPayload":
        if self.is_required and self.min_selections < 1:
            self.min_selections = 1
        if self.max_selections < self.min_selections:
            raise ValueError("max_selections tidak boleh lebih kecil dari min_selections")
        active_items = [item for item in self.items if item.is_active]
        if self.is_active and len(active_items) < self.min_selections:
            raise ValueError("Jumlah pilihan aktif kurang dari min_selections")
        return self


class ProductOptionsUpdateRequest(BaseModel):
    groups: List[OptionGroupPayload] = Field(default_factory=list)


class OptionItemResponse(BaseModel):
    id: int
    name: str
    price_delta: Decimal
    sort_order: int
    is_active: bool

    class Config:
        from_attributes = True


class OptionGroupResponse(BaseModel):
    id: int
    name: str
    is_required: bool
    min_selections: int
    max_selections: int
    sort_order: int
    is_active: bool
    items: List[OptionItemResponse] = []

    class Config:
        from_attributes = True


def _get_product_or_404(db: Session, business_id: int, product_id: int) -> Product:
    product = (
        db.query(Product)
        .filter(Product.id == product_id, Product.business_id == business_id)
        .first()
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    return product


def _serialize_groups(groups: List[ProductOptionGroup]) -> list[dict]:
    return [
        {
            "name": g.name,
            "is_required": g.is_required,
            "min_selections": g.min_selections,
            "max_selections": g.max_selections,
            "is_active": g.is_active,
            "items": [
                {
                    "name": i.name,
                    "price_delta": str(i.price_delta),
                    "is_active": i.is_active,
                }
                for i in g.items
            ],
        }
        for g in groups
    ]


@router.get("/", response_model=List[OptionGroupResponse])
def get_product_options(
    business_id: int,
    product_id: int,
    include_inactive: bool = False,
    db: Session = Depends(get_db),
):
    product = _get_product_or_404(db, business_id, product_id)
    groups = product.option_groups
    if include_inactive:
        return groups

    result = []
    for group in groups:
        if not group.is_active:
            continue
        active_items = [item for item in group.items if item.is_active]
        if not active_items:
            continue
        result.append(
            OptionGroupResponse(
                id=group.id,
                name=group.name,
                is_required=group.is_required,
                min_selections=group.min_selections,
                max_selections=group.max_selections,
                sort_order=group.sort_order,
                is_active=group.is_active,
                items=[OptionItemResponse.model_validate(item) for item in active_items],
            )
        )
    return result


@router.put(
    "/",
    response_model=List[OptionGroupResponse],
    dependencies=[Depends(require_roles("OWNER", "MANAGER"))],
)
def replace_product_options(
    business_id: int,
    product_id: int,
    payload: ProductOptionsUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    product = _get_product_or_404(db, business_id, product_id)
    before_snapshot = {"option_groups": _serialize_groups(product.option_groups)}

    for existing_group in list(product.option_groups):
        db.delete(existing_group)
    db.flush()

    for g_idx, group_data in enumerate(payload.groups):
        new_group = ProductOptionGroup(
            business_id=business_id,
            product_id=product.id,
            name=group_data.name,
            is_required=group_data.is_required,
            min_selections=group_data.min_selections,
            max_selections=group_data.max_selections,
            sort_order=group_data.sort_order or g_idx,
            is_active=group_data.is_active,
        )
        db.add(new_group)
        db.flush()

        for i_idx, item_data in enumerate(group_data.items):
            db.add(
                ProductOptionItem(
                    group_id=new_group.id,
                    name=item_data.name,
                    price_delta=item_data.price_delta,
                    sort_order=item_data.sort_order or i_idx,
                    is_active=item_data.is_active,
                )
            )

    db.flush()
    db.refresh(product)

    record_audit(
        db,
        business_id=business_id,
        user_id=current_user.id,
        action="UPDATE_OPTIONS",
        entity_type="PRODUCT",
        entity_id=product.id,
        description=f"Memperbarui varian & modifier produk '{product.name}'",
        before_data=before_snapshot,
        after_data={"option_groups": _serialize_groups(product.option_groups)},
    )
    db.commit()
    db.refresh(product)
    return product.option_groups