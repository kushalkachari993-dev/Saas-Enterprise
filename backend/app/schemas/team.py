import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, field_validator

from app.schemas.auth import validate_password_length
from app.schemas.validators import validate_phone_10


class RoleResponse(BaseModel):
    key: str
    name: str
    permissions: list[str]


class TeamMemberCreate(BaseModel):
    name: str
    email: EmailStr
    phone: str | None = None
    password: str
    role_key: str

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        return validate_phone_10(value)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        return validate_password_length(value)


class TeamMemberRoleUpdate(BaseModel):
    role_key: str


class TeamMemberResponse(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    name: str
    email: str | None
    phone: str | None
    role_key: str
    role_name: str
    invitation_status: str
    disabled_at: datetime | None
    created_at: datetime
