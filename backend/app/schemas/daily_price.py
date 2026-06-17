from datetime import date
from decimal import Decimal
import uuid

from pydantic import BaseModel


class DailyPriceCreate(BaseModel):
    product_id: uuid.UUID
    price_date: date
    price: Decimal
    source: str = "manual"


class DailyPriceResponse(BaseModel):
    id: uuid.UUID
    product_id: uuid.UUID
    price_date: date
    price: Decimal
    previous_price: Decimal | None
    source: str

    model_config = {"from_attributes": True}
