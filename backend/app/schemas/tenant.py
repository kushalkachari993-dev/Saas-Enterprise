from pydantic import BaseModel


class TenantResponse(BaseModel):
    id: str
    business_name: str
    slug: str
    industry: str
    status: str
    plan_key: str = "free"
    plan_status: str = "active"
    trial_ends_at: str | None = None
    contact_phone: str | None
    whatsapp_phone: str | None
    location: str | None


class TenantContextResponse(BaseModel):
    tenant: TenantResponse
    role: str
    permissions: list[str]


class TenantUsageItem(BaseModel):
    used: int
    limit: int | None
    remaining: int | None


class TenantUsageResponse(BaseModel):
    plan_key: str
    plan_name: str
    plan_status: str
    trial_ends_at: str | None
    usage: dict[str, TenantUsageItem]
