from datetime import datetime
from sqlalchemy import Column, DateTime, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import relationship
from app.core.database import Base


class Sale(Base):
    __tablename__ = "sales"

    id = Column(Integer, primary_key=True, index=True)
    business_id = Column(Integer, ForeignKey("businesses.id"), nullable=False)
    transaction_number = Column(String, unique=True, nullable=False)
    order_type = Column(String(20), nullable=False, default="DINE_IN", server_default="DINE_IN")
    table_number = Column(String(32), nullable=True)
    subtotal = Column(Numeric(12, 2), nullable=True)
    tax_rate_snapshot = Column(Numeric(5, 2), nullable=False, default=0, server_default="0")
    tax_amount = Column(Numeric(12, 2), nullable=False, default=0, server_default="0")
    total_amount = Column(Numeric(12, 2), nullable=False)
    total_cost = Column(Numeric(12, 2), nullable=False)  # COGS total
    discount = Column(Numeric(12, 2), default=0)
    payment_method = Column(String, nullable=False)  # CASH, TRANSFER, QRIS
    amount_received = Column(Numeric(12, 2), nullable=False)
    change_amount = Column(Numeric(12, 2), nullable=False)
    status = Column(String, default="COMPLETED")  # COMPLETED, CANCELLED
    cashier_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    cancelled_at = Column(DateTime, nullable=True)
    cancelled_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    cancel_reason = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    business = relationship("Business", back_populates="sales")
    cashier = relationship("User", foreign_keys=[cashier_user_id])
    cancelled_by = relationship("User", foreign_keys=[cancelled_by_user_id])
    items = relationship("SaleItem", back_populates="sale", cascade="all, delete-orphan")

    @property
    def cashier_name(self) -> str | None:
        return self.cashier.full_name if self.cashier else None


class SaleItem(Base):
    __tablename__ = "sale_items"

    id = Column(Integer, primary_key=True, index=True)
    sale_id = Column(Integer, ForeignKey("sales.id", ondelete="CASCADE"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    quantity = Column(Integer, nullable=False)
    base_unit_price = Column(Numeric(12, 2), nullable=True)
    unit_selling_price = Column(Numeric(12, 2), nullable=False)
    unit_cost_price = Column(Numeric(12, 2), nullable=False)
    subtotal = Column(Numeric(12, 2), nullable=False)
    note = Column(String(255), nullable=True)

    sale = relationship("Sale", back_populates="items")
    product = relationship("Product", back_populates="sale_items")
    selected_options = relationship(
        "SaleItemOption",
        back_populates="sale_item",
        cascade="all, delete-orphan",
        order_by="SaleItemOption.id",
    )

    @property
    def product_name(self) -> str:
        return self.product.name


class SaleItemOption(Base):
    __tablename__ = "sale_item_options"

    id = Column(Integer, primary_key=True, index=True)
    sale_item_id = Column(Integer, ForeignKey("sale_items.id", ondelete="CASCADE"), nullable=False, index=True)
    option_item_id = Column(Integer, ForeignKey("product_option_items.id", ondelete="SET NULL"), nullable=True)
    group_name_snapshot = Column(String(100), nullable=False)
    option_name_snapshot = Column(String(100), nullable=False)
    price_delta_snapshot = Column(Numeric(12, 2), nullable=False, default=0)

    sale_item = relationship("SaleItem", back_populates="selected_options")