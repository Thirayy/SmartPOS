from datetime import datetime
from decimal import Decimal
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from app.core.database import Base


class Ingredient(Base):
    __tablename__ = "ingredients"

    id = Column(Integer, primary_key=True, index=True)
    business_id = Column(
        Integer,
        ForeignKey("businesses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name = Column(String(120), nullable=False)
    sku = Column(String(64), nullable=True)
    unit = Column(String(32), nullable=False)
    current_stock = Column(
        Numeric(12, 3), nullable=False, default=Decimal("0.000")
    )
    low_stock_threshold = Column(
        Numeric(12, 3), nullable=False, default=Decimal("0.000")
    )
    unit_cost = Column(
        Numeric(12, 2), nullable=False, default=Decimal("0.00")
    )
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    movements = relationship(
        "IngredientMovement",
        back_populates="ingredient",
        cascade="all, delete-orphan",
    )
    recipe_items = relationship(
        "ProductRecipeItem",
        back_populates="ingredient",
        cascade="all, delete-orphan",
    )


class IngredientMovement(Base):
    __tablename__ = "ingredient_movements"

    id = Column(Integer, primary_key=True, index=True)
    ingredient_id = Column(
        Integer,
        ForeignKey("ingredients.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    business_id = Column(
        Integer,
        ForeignKey("businesses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    movement_type = Column(
        String(32), nullable=False
    )  # STOCK_IN, WASTE, STOCK_OUT, SALE_DEDUCT, SALE_RETURN
    quantity = Column(Numeric(12, 3), nullable=False)
    unit_cost_snapshot = Column(Numeric(12, 2), nullable=True)
    reason = Column(String(255), nullable=True)
    reference_sale_id = Column(Integer, nullable=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    ingredient = relationship("Ingredient", back_populates="movements")


class ProductRecipeItem(Base):
    __tablename__ = "product_recipe_items"
    __table_args__ = (
        UniqueConstraint(
            "product_id",
            "ingredient_id",
            name="uq_product_recipe_product_ingredient",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    business_id = Column(
        Integer,
        ForeignKey("businesses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id = Column(
        Integer,
        ForeignKey("products.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    ingredient_id = Column(
        Integer,
        ForeignKey("ingredients.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    quantity_required = Column(Numeric(12, 3), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    ingredient = relationship("Ingredient", back_populates="recipe_items")
