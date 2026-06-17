from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission, require_tenant
from app.core.database import get_db
from app.models.commerce import InventoryBatch, Product, StockMovement, Supplier
from app.models.tenant import Tenant
from app.models.user import User
from app.schemas.inventory import InventoryBatchCreate, InventoryBatchResponse, InventorySummaryResponse, StockMovementCreate, StockMovementResponse
from app.services.audit import write_audit


router = APIRouter()


def ensure_product(db: Session, tenant_id, product_id):
    product = db.scalar(select(Product).where(Product.id == product_id, Product.tenant_id == tenant_id))
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found in this tenant")
    return product


def ensure_supplier(db: Session, tenant_id, supplier_id):
    if not supplier_id:
        return None
    supplier = db.scalar(select(Supplier).where(Supplier.id == supplier_id, Supplier.tenant_id == tenant_id))
    if not supplier:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Supplier not found in this tenant")
    return supplier


@router.get("/batches", response_model=list[InventoryBatchResponse])
def list_batches(tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> list[InventoryBatch]:
    return list(db.scalars(select(InventoryBatch).where(InventoryBatch.tenant_id == tenant.id).order_by(InventoryBatch.received_at.desc())))


@router.post("/batches", response_model=InventoryBatchResponse, status_code=status.HTTP_201_CREATED)
def create_batch(
    payload: InventoryBatchCreate,
    tenant: Tenant = Depends(require_permission("inventory:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> InventoryBatch:
    ensure_product(db, tenant.id, payload.product_id)
    ensure_supplier(db, tenant.id, payload.supplier_id)
    batch = InventoryBatch(tenant_id=tenant.id, **payload.model_dump())
    db.add(batch)
    db.flush()
    movement = StockMovement(
        tenant_id=tenant.id,
        product_id=batch.product_id,
        inventory_batch_id=batch.id,
        movement_type="stock_in",
        quantity=batch.quantity,
        reason="Manual inventory batch entry",
        created_by=current_user.id,
    )
    db.add(movement)
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action="Created inventory batch", entity_type="inventory_batches", entity_id=batch.id)
    db.commit()
    db.refresh(batch)
    return batch


@router.get("/movements", response_model=list[StockMovementResponse])
def list_movements(tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> list[StockMovement]:
    return list(db.scalars(select(StockMovement).where(StockMovement.tenant_id == tenant.id).order_by(StockMovement.created_at.desc())))


@router.post("/movements", response_model=StockMovementResponse, status_code=status.HTTP_201_CREATED)
def create_movement(
    payload: StockMovementCreate,
    tenant: Tenant = Depends(require_permission("inventory:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StockMovement:
    ensure_product(db, tenant.id, payload.product_id)
    if payload.inventory_batch_id:
        batch = db.scalar(select(InventoryBatch).where(InventoryBatch.id == payload.inventory_batch_id, InventoryBatch.tenant_id == tenant.id))
        if not batch:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Inventory batch not found in this tenant")
    movement = StockMovement(tenant_id=tenant.id, created_by=current_user.id, **payload.model_dump())
    db.add(movement)
    db.flush()
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Created stock movement {movement.movement_type}", entity_type="stock_movements", entity_id=movement.id)
    db.commit()
    db.refresh(movement)
    return movement


@router.get("/summary", response_model=list[InventorySummaryResponse])
def inventory_summary(tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> list[InventorySummaryResponse]:
    products = list(db.scalars(select(Product).where(Product.tenant_id == tenant.id).order_by(Product.name)))
    batches = list(db.scalars(select(InventoryBatch).where(InventoryBatch.tenant_id == tenant.id)))
    rows: list[InventorySummaryResponse] = []
    for product in products:
        product_batches = [batch for batch in batches if batch.product_id == product.id]
        total = sum((batch.quantity for batch in product_batches), Decimal("0"))
        reserved = sum((batch.reserved_quantity for batch in product_batches), Decimal("0"))
        damaged = sum((batch.damaged_quantity for batch in product_batches), Decimal("0"))
        rows.append(
            InventorySummaryResponse(
                product_id=product.id,
                product_name=product.name,
                unit_type=product.unit_type,
                total_quantity=total,
                reserved_quantity=reserved,
                damaged_quantity=damaged,
                available_quantity=total - reserved - damaged,
            )
        )
    return rows
