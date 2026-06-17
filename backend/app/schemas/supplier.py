import uuid
from decimal import Decimal

from pydantic import BaseModel, field_validator

from app.schemas.validators import validate_phone_10


class SupplierCreate(BaseModel):
    name: str
    phone: str | None = None
    location: str | None = None
    reliability_score: Decimal = Decimal("0")

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        return validate_phone_10(value)


class SupplierUpdate(BaseModel):
    name: str | None = None
    phone: str | None = None
    location: str | None = None
    reliability_score: Decimal | None = None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        return validate_phone_10(value)


class SupplierResponse(BaseModel):
    id: uuid.UUID
    name: str
    phone: str | None = None
    location: str | None = None
    reliability_score: Decimal

    model_config = {"from_attributes": True}
