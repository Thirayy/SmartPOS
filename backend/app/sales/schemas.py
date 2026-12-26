from datetime import datetime
from decimal import Decimal
from typing import List, Optional
from pydantic import BaseModel, Field, field_validator

ALLOWED_PAYMENT_METHODS = {"CASH", "TRANSFER", "QRIS"}
ALLOWED_ORDER_TYPES = {"DINE_IN", "TAKEAWAY", "DELIVERY"}


class SaleItemRequest(BaseModel):
    product_id: int
    quantity: int = Field(gt=0)
    option_item_ids: List[int] = Field(default_factory=list)
    note: Optional[str] = Field(default=None, max_length=255)

    @field_validator("note")
    @classmethod
    def normalize_note(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class CheckoutRequest(BaseModel):
    payment_method: str  # CASH, TRANSFER, QRIS
    amount_received: Decimal = Field(ge=0)
    discount: Decimal = Field(default=Decimal("0.00"), ge=0)
    order_type: str = Field(default="DINE_IN")
    table_number: Optional[str] = Field(default=None, max_length=32)
    items: List[SaleItemRequest] = Field(min_length=1)
    idempotency_key: Optional[str] = Field(default=None, max_length=128)

    @field_validator("payment_method")
    @classmethod
    def validate_payment_method(cls, value: str) -> str:
        normalized = value.strip().upper()
        if normalized not in ALLOWED_PAYMENT_METHODS:
            raise ValueError("Metode pembayaran harus CASH, TRANSFER, atau QRIS")
        return normalized

    @field_validator("order_type")
    @classmethod
    def validate_order_type(cls, value: str) -> str:
        normalized = value.strip().upper()
        if normalized not in ALLOWED_ORDER_TYPES:
            raise ValueError("Tipe order harus DINE_IN, TAKEAWAY, atau DELIVERY")
        return normalized

    @field_validator("table_number")
    @classmethod
    def normalize_table_number(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("idempotency_key")
    @classmethod
    def normalize_idempotency_key(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class SaleItemOptionResponse(BaseModel):
    id: int
    option_item_id: Optional[int] = None
    group_name_snapshot: str
    option_name_snapshot: str
    price_delta_snapshot: Decimal

    class Config:
        from_attributes = True


class SaleItemResponse(BaseModel):
    id: int
    product_id: int
    product_name: str
    quantity: int
    returned_quantity: int = 0
    remaining_quantity: int = 0
    base_unit_price: Optional[Decimal] = None
    unit_selling_price: Decimal
    unit_cost_price: Decimal
    subtotal: Decimal
    note: Optional[str] = None
    selected_options: List[SaleItemOptionResponse] = []

    class Config:
        from_attributes = True


class SaleCancelRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)

    @field_validator("reason")
    @classmethod
    def normalize_reason(cls, value: str) -> str:
        normalized = value.strip()
        if len(normalized) < 3:
            raise ValueError("Alasan minimal 3 karakter")
        return normalized


class PartialReturnItemRequest(BaseModel):
    sale_item_id: int
    quantity: int = Field(gt=0)


class PartialReturnRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)
    items: List[PartialReturnItemRequest] = Field(min_length=1)

    @field_validator("reason")
    @classmethod
    def normalize_reason(cls, value: str) -> str:
        normalized = value.strip()
        if len(normalized) < 3:
            raise ValueError("Alasan minimal 3 karakter")
        return normalized


class SaleReturnItemResponse(BaseModel):
    id: int
    sale_item_id: int
    product_id: int
    product_name: str
    quantity: int
    unit_selling_price: Decimal
    unit_cost_price: Decimal
    subtotal: Decimal

    class Config:
        from_attributes = True


class SaleReturnResponse(BaseModel):
    id: int
    sale_id: int
    return_number: str
    returned_subtotal: Decimal
    refunded_discount: Decimal
    refunded_tax: Decimal
    refund_amount: Decimal
    refunded_cost: Decimal
    reason: str
    created_by_user_id: int
    created_by_name: Optional[str] = None
    created_at: Optional[datetime] = None
    items: List[SaleReturnItemResponse] = []

    class Config:
        from_attributes = True


class SaleResponse(BaseModel):
    id: int
    business_id: int
    transaction_number: str
    order_type: str = "DINE_IN"
    table_number: Optional[str] = None
    subtotal: Optional[Decimal] = None
    tax_rate_snapshot: Decimal = Decimal("0.00")
    tax_amount: Decimal = Decimal("0.00")
    total_amount: Decimal
    total_cost: Decimal
    discount: Decimal
    returned_amount: Decimal = Decimal("0.00")
    payment_method: str
    amount_received: Decimal
    change_amount: Decimal
    status: str
    cashier_user_id: int
    cashier_name: Optional[str] = None
    cancelled_at: Optional[datetime] = None
    cancelled_by_user_id: Optional[int] = None
    cancel_reason: Optional[str] = None
    created_at: Optional[datetime] = None
    items: List[SaleItemResponse] = []
    returns: List[SaleReturnResponse] = []

    class Config:
        from_attributes = True
