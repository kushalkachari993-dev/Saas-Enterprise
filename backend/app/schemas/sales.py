import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel


class SalesOrderItemCreate(BaseModel):
    product_id: uuid.UUID
    quantity: Decimal
    price_per_unit: Decimal


class SalesOrderCreate(BaseModel):
    customer_id: uuid.UUID
    order_date: date
    payment_status: str = "pending"
    items: list[SalesOrderItemCreate]


class SalesOrderItemResponse(BaseModel):
    id: uuid.UUID
    product_id: uuid.UUID
    quantity: Decimal
    price_per_unit: Decimal

    model_config = {"from_attributes": True}


class SalesOrderResponse(BaseModel):
    id: uuid.UUID
    customer_id: uuid.UUID
    order_date: date
    total_amount: Decimal
    payment_status: str
    dispatch_status: str
    delivery_status: str
    items: list[SalesOrderItemResponse] = []

    model_config = {"from_attributes": True}


class SalesPaymentUpdate(BaseModel):
    payment_status: str


class SalesOrderItemUpdate(BaseModel):
    id: uuid.UUID
    quantity: Decimal | None = None
    price_per_unit: Decimal | None = None


class SalesOrderUpdate(BaseModel):
    order_date: date | None = None
    payment_status: str | None = None
    items: list[SalesOrderItemUpdate] | None = None
