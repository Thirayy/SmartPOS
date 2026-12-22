from datetime import datetime
from decimal import Decimal
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import relationship
from app.core.database import Base


class Business(Base):
    __tablename__ = "businesses"

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String, nullable=False)
    category = Column(String, nullable=False)
    location = Column(String, nullable=False)
    tax_enabled = Column(Boolean, nullable=False, default=False, server_default="false")
    tax_name = Column(String(50), nullable=False, default="PB1", server_default="PB1")
    tax_rate = Column(Numeric(5, 2), nullable=False, default=Decimal("10.00"), server_default="10.00")
    created_at = Column(DateTime, default=datetime.utcnow)

    owner = relationship("User", back_populates="businesses")
    members = relationship(
        "BusinessMember", back_populates="business", cascade="all, delete-orphan"
    )
    products = relationship("Product", back_populates="business", cascade="all, delete-orphan")
    sales = relationship("Sale", back_populates="business", cascade="all, delete-orphan")
    expenses = relationship("Expense", back_populates="business", cascade="all, delete-orphan")
    audit_logs = relationship(
        "AuditLog", back_populates="business", cascade="all, delete-orphan"
    )
    shifts = relationship(
        "Shift", back_populates="business", cascade="all, delete-orphan"
    )