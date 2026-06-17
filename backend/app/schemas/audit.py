import uuid
from datetime import datetime

from pydantic import BaseModel


class AuditLogResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID | None
    actor_user_id: uuid.UUID | None
    actor_name: str | None = None
    actor_email: str | None = None
    action: str
    entity_type: str | None
    entity_id: uuid.UUID | None
    metadata: dict
    created_at: datetime


class AuditLogSummaryResponse(BaseModel):
    total: int
    by_entity_type: dict[str, int]
