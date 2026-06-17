import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel


class InventoryBatchCreate(BaseModel):
    product_id: uuid.UUID
    supplier_id: uuid.UUID | None = None
    warehouse_location: str = "main"
    quantity: Decimal
    reserved_quantity: Decimal = Decimal("0")
    damaged_quantity: Decimal = Decimal("0")
    quality_grade: str | None = None


class InventoryBatchResponse(InventoryBatchCreate):
    id: uuid.UUID
    received_at: datetime

    model_config = {"from_attributes": True}


class StockMovementCreate(BaseModel):
    product_id: uuid.UUID
    inventory_batch_id: uuid.UUID | None = None
    movement_type: str
    quantity: Decimal
    reason: str | None = None


class StockMovementResponse(StockMovementCreate):
    id: uuid.UUID
    created_at: datetime

    model_config = {"from_attributes": True}


class InventorySummaryResponse(BaseModel):
    product_id: uuid.UUID
    product_name: str
    unit_type: str
    total_quantity: Decimal
    reserved_quantity: Decimal
    damaged_quantity: Decimal
    available_quantity: Decimal
