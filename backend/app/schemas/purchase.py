import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel


class PurchaseOrderItemCreate(BaseModel):
    product_id: uuid.UUID
    quantity: Decimal
    price_per_unit: Decimal
    quality_grade: str | None = None
    warehouse_location: str = "main"


class PurchaseOrderCreate(BaseModel):
    supplier_id: uuid.UUID
    purchase_date: date
    payment_status: str = "pending"
    transport_status: str = "incoming"
    items: list[PurchaseOrderItemCreate]


class PurchaseOrderItemResponse(BaseModel):
    id: uuid.UUID
    product_id: uuid.UUID
    quantity: Decimal
    price_per_unit: Decimal
    quality_grade: str | None

    model_config = {"from_attributes": True}


class PurchaseOrderResponse(BaseModel):
    id: uuid.UUID
    supplier_id: uuid.UUID
    purchase_date: date
    total_amount: Decimal
    payment_status: str
    transport_status: str
    items: list[PurchaseOrderItemResponse] = []

    model_config = {"from_attributes": True}
