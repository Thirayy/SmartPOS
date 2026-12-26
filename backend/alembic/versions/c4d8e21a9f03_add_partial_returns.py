"""add partial returns

Revision ID: c4d8e21a9f03
Revises: f8a5becf2d0b
Create Date: 2026-12-26 14:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c4d8e21a9f03"
down_revision: Union[str, Sequence[str], None] = "f8a5becf2d0b"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "sale_items",
        sa.Column("returned_quantity", sa.Integer(), nullable=False, server_default="0"),
    )

    op.create_table(
        "sale_returns",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("sale_id", sa.Integer(), nullable=False),
        sa.Column("business_id", sa.Integer(), nullable=False),
        sa.Column("return_number", sa.String(length=64), nullable=False),
        sa.Column("returned_subtotal", sa.Numeric(12, 2), nullable=False),
        sa.Column("refunded_discount", sa.Numeric(12, 2), nullable=False, server_default="0"),
        sa.Column("refunded_tax", sa.Numeric(12, 2), nullable=False, server_default="0"),
        sa.Column("refund_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("refunded_cost", sa.Numeric(12, 2), nullable=False),
        sa.Column("reason", sa.String(length=500), nullable=False),
        sa.Column("created_by_user_id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["sale_id"], ["sales.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["business_id"], ["businesses.id"]),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("return_number"),
    )
    op.create_index(op.f("ix_sale_returns_id"), "sale_returns", ["id"], unique=False)
    op.create_index(op.f("ix_sale_returns_sale_id"), "sale_returns", ["sale_id"], unique=False)
    op.create_index(op.f("ix_sale_returns_business_id"), "sale_returns", ["business_id"], unique=False)

    op.create_table(
        "sale_return_items",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("sale_return_id", sa.Integer(), nullable=False),
        sa.Column("sale_item_id", sa.Integer(), nullable=False),
        sa.Column("product_id", sa.Integer(), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("unit_selling_price", sa.Numeric(12, 2), nullable=False),
        sa.Column("unit_cost_price", sa.Numeric(12, 2), nullable=False),
        sa.Column("subtotal", sa.Numeric(12, 2), nullable=False),
        sa.ForeignKeyConstraint(["sale_return_id"], ["sale_returns.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["sale_item_id"], ["sale_items.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["product_id"], ["products.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_sale_return_items_id"), "sale_return_items", ["id"], unique=False)
    op.create_index(
        op.f("ix_sale_return_items_sale_return_id"),
        "sale_return_items",
        ["sale_return_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_sale_return_items_sale_item_id"),
        "sale_return_items",
        ["sale_item_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_sale_return_items_sale_item_id"), table_name="sale_return_items")
    op.drop_index(op.f("ix_sale_return_items_sale_return_id"), table_name="sale_return_items")
    op.drop_index(op.f("ix_sale_return_items_id"), table_name="sale_return_items")
    op.drop_table("sale_return_items")

    op.drop_index(op.f("ix_sale_returns_business_id"), table_name="sale_returns")
    op.drop_index(op.f("ix_sale_returns_sale_id"), table_name="sale_returns")
    op.drop_index(op.f("ix_sale_returns_id"), table_name="sale_returns")
    op.drop_table("sale_returns")

    op.drop_column("sale_items", "returned_quantity")
