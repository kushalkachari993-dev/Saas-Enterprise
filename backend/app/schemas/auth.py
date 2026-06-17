from pydantic import BaseModel, EmailStr, field_validator

from app.schemas.validators import validate_phone_10


def validate_password_policy(value: str) -> str:
    if len(value) < 10:
        raise ValueError("Password must be at least 10 characters")
    if not any(char.isalpha() for char in value):
        raise ValueError("Password must include at least one letter")
    if not any(char.isdigit() for char in value):
        raise ValueError("Password must include at least one number")
    if value.lower() in {"password", "password1", "password12", "adminpassword123"}:
        raise ValueError("Password is too common")
    return value


def validate_password_length(value: str) -> str:
    return validate_password_policy(value)


class RegisterRequest(BaseModel):
    owner_name: str
    business_name: str
    email: EmailStr
    password: str
    industry: str = "natural_rubber"
    phone: str | None = None
    location: str | None = None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        return validate_phone_10(value)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        return validate_password_length(value)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    mfa_code: str | None = None
    recovery_code: str | None = None


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetRequestResponse(BaseModel):
    message: str
    reset_token: str | None = None


class PasswordResetConfirmRequest(BaseModel):
    token: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        return validate_password_length(value)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        return validate_password_length(value)


class MessageResponse(BaseModel):
    message: str


class TokenResponse(BaseModel):
    access_token: str | None = None
    token_type: str = "bearer"
    session_id: str | None = None
    mfa_required: bool = False


class CurrentUserResponse(BaseModel):
    id: str
    name: str
    email: str | None
    is_platform_admin: bool
    mfa_enabled: bool = False


class SessionResponse(BaseModel):
    id: str
    ip_address: str | None
    user_agent: str | None
    expires_at: str
    revoked_at: str | None
    created_at: str


class MfaSetupResponse(BaseModel):
    secret: str
    provisioning_uri: str


class MfaConfirmRequest(BaseModel):
    code: str


class MfaConfirmResponse(BaseModel):
    message: str
    recovery_codes: list[str]


class MfaDisableRequest(BaseModel):
    current_password: str
    code: str | None = None
    recovery_code: str | None = None
