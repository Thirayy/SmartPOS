"""add ingredients recipes and waste

Revision ID: a3c91d4e72b1
Revises: f8a5becf2d0b
Create Date: 2026-12-26 11:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "a3c91d4e72b1"
down_revision: Union[str, Sequence[str], None] = "f8a5becf2d0b"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "ingredients",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("business_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("sku", sa.String(length=64), nullable=True),
        sa.Column("unit", sa.String(length=32), nullable=False),
        sa.Column(
            "current_stock",
            sa.Numeric(precision=12, scale=3),
            server_default="0.000",
            nullable=False,
        ),
        sa.Column(
            "low_stock_threshold",
            sa.Numeric(precision=12, scale=3),
            server_default="0.000",
            nullable=False,
        ),
        sa.Column(
            "unit_cost",
            sa.Numeric(precision=12, scale=2),
            server_default="0.00",
            nullable=False,
        ),
        sa.Column(
            "is_active",
            sa.Boolean(),
            server_default=sa.text("true"),
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_ingredients_id"), "ingredients", ["id"], unique=False)
    op.create_index(
        op.f("ix_ingredients_business_id"),
        "ingredients",
        ["business_id"],
        unique=False,
    )

    op.create_table(
        "ingredient_movements",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ingredient_id", sa.Integer(), nullable=False),
        sa.Column("business_id", sa.Integer(), nullable=False),
        sa.Column("movement_type", sa.String(length=32), nullable=False),
        sa.Column("quantity", sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column(
            "unit_cost_snapshot", sa.Numeric(precision=12, scale=2), nullable=True
        ),
        sa.Column("reason", sa.String(length=255), nullable=True),
        sa.Column("reference_sale_id", sa.Integer(), nullable=True),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["ingredient_id"], ["ingredients.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_ingredient_movements_id"),
        "ingredient_movements",
        ["id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_ingredient_movements_ingredient_id"),
        "ingredient_movements",
        ["ingredient_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_ingredient_movements_business_id"),
        "ingredient_movements",
        ["business_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_ingredient_movements_reference_sale_id"),
        "ingredient_movements",
        ["reference_sale_id"],
        unique=False,
    )

    op.create_table(
        "product_recipe_items",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("business_id", sa.Integer(), nullable=False),
        sa.Column("product_id", sa.Integer(), nullable=False),
        sa.Column("ingredient_id", sa.Integer(), nullable=False),
        sa.Column(
            "quantity_required", sa.Numeric(precision=12, scale=3), nullable=False
        ),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["ingredient_id"], ["ingredients.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["product_id"], ["products.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "product_id",
            "ingredient_id",
            name="uq_product_recipe_product_ingredient",
        ),
    )
    op.create_index(
        op.f("ix_product_recipe_items_id"),
        "product_recipe_items",
        ["id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_product_recipe_items_business_id"),
        "product_recipe_items",
        ["business_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_product_recipe_items_product_id"),
        "product_recipe_items",
        ["product_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_product_recipe_items_ingredient_id"),
        "product_recipe_items",
        ["ingredient_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_product_recipe_items_ingredient_id"),
        table_name="product_recipe_items",
    )
    op.drop_index(
        op.f("ix_product_recipe_items_product_id"),
        table_name="product_recipe_items",
    )
    op.drop_index(
        op.f("ix_product_recipe_items_business_id"),
        table_name="product_recipe_items",
    )
    op.drop_index(
        op.f("ix_product_recipe_items_id"),
        table_name="product_recipe_items",
    )
    op.drop_table("product_recipe_items")

    op.drop_index(
        op.f("ix_ingredient_movements_reference_sale_id"),
        table_name="ingredient_movements",
    )
    op.drop_index(
        op.f("ix_ingredient_movements_business_id"),
        table_name="ingredient_movements",
    )
    op.drop_index(
        op.f("ix_ingredient_movements_ingredient_id"),
        table_name="ingredient_movements",
    )
    op.drop_index(
        op.f("ix_ingredient_movements_id"),
        table_name="ingredient_movements",
    )
    op.drop_table("ingredient_movements")

    op.drop_index(
        op.f("ix_ingredients_business_id"), table_name="ingredients"
    )
    op.drop_index(op.f("ix_ingredients_id"), table_name="ingredients")
    op.drop_table("ingredients")
