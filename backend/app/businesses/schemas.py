from decimal import Decimal
from typing import Optional
from pydantic import BaseModel, Field, field_validator


class BusinessResponse(BaseModel):
    id: int
    owner_user_id: int
    name: str
    category: str
    location: str
    tax_enabled: bool = False
    tax_name: str = "PB1"
    tax_rate: Decimal = Decimal("10.00")

    class Config:
        from_attributes = True


class BusinessUpdate(BaseModel):
    name: str
    category: str
    location: str
    tax_enabled: Optional[bool] = None
    tax_name: Optional[str] = Field(default=None, min_length=1, max_length=50)
    tax_rate: Optional[Decimal] = Field(default=None, ge=0, le=100)

    @field_validator("tax_name")
    @classmethod
    def normalize_tax_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Nama pajak tidak boleh kosong")
        return cleaned