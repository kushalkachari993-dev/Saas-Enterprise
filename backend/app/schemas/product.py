from decimal import Decimal
import uuid

from pydantic import BaseModel


class ProductCreate(BaseModel):
    name: str
    grade: str | None = None
    unit_type: str
    default_price: Decimal = Decimal("0")
    status: str = "active"


class ProductUpdate(BaseModel):
    name: str | None = None
    grade: str | None = None
    unit_type: str | None = None
    default_price: Decimal | None = None
    status: str | None = None


class ProductResponse(ProductCreate):
    id: uuid.UUID

    model_config = {"from_attributes": True}
