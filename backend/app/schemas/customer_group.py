import uuid
from datetime import datetime

from pydantic import BaseModel


class CustomerGroupCreate(BaseModel):
    name: str
    description: str | None = None


class CustomerGroupUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    is_active: bool | None = None


class CustomerGroupAssign(BaseModel):
    customer_ids: list[uuid.UUID]


class CustomerGroupResponse(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None = None
    is_active: bool
    customer_count: int = 0
    created_at: datetime

    model_config = {"from_attributes": True}
