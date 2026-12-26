from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

StockQty = Annotated[Decimal, Field(ge=Decimal("0"), max_digits=12, decimal_places=3)]
PositiveStockQty = Annotated[Decimal, Field(gt=Decimal("0"), max_digits=12, decimal_places=3)]
MoneyAmount = Annotated[Decimal, Field(ge=Decimal("0"), max_digits=12, decimal_places=2)]


class IngredientCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    sku: Optional[str] = Field(default=None, max_length=64)
    unit: str = Field(..., min_length=1, max_length=32)
    current_stock: StockQty = Decimal("0.000")
    low_stock_threshold: StockQty = Decimal("0.000")
    unit_cost: MoneyAmount = Decimal("0.00")


class IngredientUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    sku: Optional[str] = Field(default=None, max_length=64)
    unit: Optional[str] = Field(default=None, min_length=1, max_length=32)
    low_stock_threshold: Optional[StockQty] = None
    unit_cost: Optional[MoneyAmount] = None
    is_active: Optional[bool] = None


class IngredientAdjustRequest(BaseModel):
    movement_type: Literal["STOCK_IN", "WASTE", "STOCK_OUT"]
    quantity: PositiveStockQty
    unit_cost: Optional[MoneyAmount] = None
    reason: str = Field(..., min_length=2, max_length=255)


class IngredientResponse(BaseModel):
    id: int
    business_id: int
    name: str
    sku: Optional[str]
    unit: str
    current_stock: Decimal
    low_stock_threshold: Decimal
    unit_cost: Decimal
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class IngredientMovementResponse(BaseModel):
    id: int
    ingredient_id: int
    ingredient_name: str
    ingredient_unit: str
    movement_type: str
    quantity: Decimal
    unit_cost_snapshot: Optional[Decimal]
    reason: Optional[str]
    reference_sale_id: Optional[int]
    user_id: Optional[int]
    created_at: datetime


class RecipeItemInput(BaseModel):
    ingredient_id: int
    quantity_required: PositiveStockQty


class ProductRecipeUpdateRequest(BaseModel):
    items: list[RecipeItemInput] = Field(default_factory=list)


class RecipeItemResponse(BaseModel):
    id: int
    ingredient_id: int
    ingredient_name: str
    ingredient_unit: str
    ingredient_unit_cost: Decimal
    ingredient_current_stock: Decimal
    quantity_required: Decimal
    line_cost: Decimal


class ProductRecipeResponse(BaseModel):
    product_id: int
    product_name: str
    product_cost_price: Decimal
    estimated_recipe_cost: Decimal
    items: list[RecipeItemResponse]
