import uuid

from pydantic import BaseModel, EmailStr, field_validator

from app.schemas.validators import validate_phone_10


class CustomerCreate(BaseModel):
    name: str
    phone: str | None = None
    email: EmailStr | None = None
    location: str | None = None
    customer_type: str = "retail"
    customer_group: str = "general"
    notification_preference: str = "whatsapp"
    notes: str | None = None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        return validate_phone_10(value)


class CustomerUpdate(BaseModel):
    name: str | None = None
    phone: str | None = None
    email: EmailStr | None = None
    location: str | None = None
    customer_type: str | None = None
    customer_group: str | None = None
    payment_status: str | None = None
    notification_preference: str | None = None
    notes: str | None = None
    is_active: bool | None = None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        return validate_phone_10(value)


class CustomerResponse(BaseModel):
    id: uuid.UUID
    name: str
    phone: str | None = None
    email: EmailStr | None = None
    location: str | None = None
    customer_type: str
    customer_group: str
    notification_preference: str
    notes: str | None = None
    payment_status: str
    is_active: bool

    model_config = {"from_attributes": True}


class CustomerImportError(BaseModel):
    row: int
    field: str
    message: str


class CustomerImportResponse(BaseModel):
    created: int
    failed: int
    errors: list[CustomerImportError]
