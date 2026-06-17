import uuid
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel


class PaymentCreate(BaseModel):
    party_type: str
    party_id: uuid.UUID
    related_type: str = "manual"
    related_id: uuid.UUID | None = None
    amount_due: Decimal
    amount_paid: Decimal = Decimal("0")
    due_date: date | None = None
    payment_mode: str | None = None
    status: str | None = None


class PaymentUpdate(BaseModel):
    amount_due: Decimal | None = None
    amount_paid: Decimal | None = None
    due_date: date | None = None
    payment_mode: str | None = None
    status: str | None = None


class PaymentResponse(BaseModel):
    id: uuid.UUID
    party_type: str
    party_id: uuid.UUID
    related_type: str
    related_id: uuid.UUID | None
    amount_due: Decimal
    amount_paid: Decimal
    due_date: date | None
    payment_mode: str | None
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class PaymentSummaryResponse(BaseModel):
    total_due: Decimal
    total_paid: Decimal
    total_pending: Decimal
    overdue_count: int
    pending_count: int
