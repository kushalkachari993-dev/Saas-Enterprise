from decimal import Decimal
import uuid

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.commerce import InventoryBatch, StockMovement


def available_quantity(db: Session, tenant_id: uuid.UUID, product_id: uuid.UUID) -> Decimal:
    batches = db.scalars(select(InventoryBatch).where(InventoryBatch.tenant_id == tenant_id, InventoryBatch.product_id == product_id))
    return sum((batch.quantity - batch.reserved_quantity - batch.damaged_quantity for batch in batches), Decimal("0"))


def reserve_stock(
    db: Session,
    *,
    tenant_id: uuid.UUID,
    product_id: uuid.UUID,
    quantity: Decimal,
    actor_user_id: uuid.UUID,
    reason: str,
) -> None:
    remaining = quantity
    batches = list(
        db.scalars(
            select(InventoryBatch)
            .where(InventoryBatch.tenant_id == tenant_id, InventoryBatch.product_id == product_id)
            .order_by(InventoryBatch.received_at.asc())
        )
    )
    if sum((batch.quantity - batch.reserved_quantity - batch.damaged_quantity for batch in batches), Decimal("0")) < quantity:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Insufficient available stock")

    for batch in batches:
        if remaining <= 0:
            break
        batch_available = batch.quantity - batch.reserved_quantity - batch.damaged_quantity
        reserve_qty = min(batch_available, remaining)
        if reserve_qty <= 0:
            continue
        batch.reserved_quantity += reserve_qty
        db.add(
            StockMovement(
                tenant_id=tenant_id,
                product_id=product_id,
                inventory_batch_id=batch.id,
                movement_type="stock_reserved",
                quantity=reserve_qty,
                reason=reason,
                created_by=actor_user_id,
            )
        )
        remaining -= reserve_qty


def dispatch_reserved_stock(
    db: Session,
    *,
    tenant_id: uuid.UUID,
    product_id: uuid.UUID,
    quantity: Decimal,
    actor_user_id: uuid.UUID,
    reason: str,
) -> None:
    remaining = quantity
    batches = list(
        db.scalars(
            select(InventoryBatch)
            .where(InventoryBatch.tenant_id == tenant_id, InventoryBatch.product_id == product_id, InventoryBatch.reserved_quantity > 0)
            .order_by(InventoryBatch.received_at.asc())
        )
    )
    if sum((batch.reserved_quantity for batch in batches), Decimal("0")) < quantity:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Insufficient reserved stock")

    for batch in batches:
        if remaining <= 0:
            break
        dispatch_qty = min(batch.reserved_quantity, remaining)
        batch.reserved_quantity -= dispatch_qty
        batch.quantity -= dispatch_qty
        db.add(
            StockMovement(
                tenant_id=tenant_id,
                product_id=product_id,
                inventory_batch_id=batch.id,
                movement_type="stock_out",
                quantity=dispatch_qty,
                reason=reason,
                created_by=actor_user_id,
            )
        )
        remaining -= dispatch_qty


def release_reserved_stock(
    db: Session,
    *,
    tenant_id: uuid.UUID,
    product_id: uuid.UUID,
    quantity: Decimal,
    actor_user_id: uuid.UUID,
    reason: str,
) -> None:
    remaining = quantity
    batches = list(
        db.scalars(
            select(InventoryBatch)
            .where(InventoryBatch.tenant_id == tenant_id, InventoryBatch.product_id == product_id, InventoryBatch.reserved_quantity > 0)
            .order_by(InventoryBatch.received_at.asc())
        )
    )
    if sum((batch.reserved_quantity for batch in batches), Decimal("0")) < quantity:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Insufficient reserved stock to release")

    for batch in batches:
        if remaining <= 0:
            break
        release_qty = min(batch.reserved_quantity, remaining)
        batch.reserved_quantity -= release_qty
        db.add(
            StockMovement(
                tenant_id=tenant_id,
                product_id=product_id,
                inventory_batch_id=batch.id,
                movement_type="stock_unreserved",
                quantity=release_qty,
                reason=reason,
                created_by=actor_user_id,
            )
        )
        remaining -= release_qty
