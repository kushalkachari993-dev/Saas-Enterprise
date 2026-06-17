import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class AiGenerateRequest(BaseModel):
    insight_type: str


class AiInsightResponse(BaseModel):
    id: uuid.UUID
    insight_type: str
    generated_text: str
    approved_at: datetime | None
    created_at: datetime

    model_config = {"from_attributes": True}


class NotificationCreate(BaseModel):
    channel: str = "whatsapp"
    audience: str = "all_customers"
    customer_group: str | None = None
    message: str
    ai_insight_id: uuid.UUID | None = None
    status: str = "draft"
    recipient_customer_ids: list[uuid.UUID] = Field(default_factory=list)


class NotificationUpdate(BaseModel):
    channel: str | None = None
    audience: str | None = None
    customer_group: str | None = None
    message: str | None = None
    status: str | None = None
    recipient_customer_ids: list[uuid.UUID] | None = None


class NotificationResponse(BaseModel):
    id: uuid.UUID
    channel: str
    audience: str
    customer_group: str | None
    message: str
    status: str
    ai_insight_id: uuid.UUID | None
    recipient_count: int = 0
    recipient_customer_ids: list[uuid.UUID] = Field(default_factory=list)
    created_at: datetime

    model_config = {"from_attributes": True}


class NotificationRecipientResponse(BaseModel):
    id: uuid.UUID
    notification_id: uuid.UUID
    customer_id: uuid.UUID
    channel: str
    delivery_status: str
    sent_at: datetime | None
    created_at: datetime

    model_config = {"from_attributes": True}


class NotificationLogResponse(BaseModel):
    id: uuid.UUID
    notification_id: uuid.UUID
    channel: str
    delivery_status: str
    provider_message_id: str | None
    error_message: str | None
    sent_at: datetime | None
    created_at: datetime

    model_config = {"from_attributes": True}


class NotificationTemplateCreate(BaseModel):
    name: str
    template_type: str = "general"
    channel: str = "whatsapp"
    body: str
    is_active: bool = True


class NotificationTemplateUpdate(BaseModel):
    name: str | None = None
    template_type: str | None = None
    channel: str | None = None
    body: str | None = None
    is_active: bool | None = None


class NotificationTemplateResponse(BaseModel):
    id: uuid.UUID
    name: str
    template_type: str
    channel: str
    body: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class NotificationTemplatePreviewRequest(BaseModel):
    body: str
    customer_id: uuid.UUID | None = None


class NotificationTemplatePreviewResponse(BaseModel):
    rendered_message: str
    variables: dict[str, str]
