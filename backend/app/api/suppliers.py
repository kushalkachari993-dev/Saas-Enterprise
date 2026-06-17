import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission, require_tenant
from app.core.database import get_db
from app.models.commerce import Supplier
from app.models.tenant import Tenant
from app.models.user import User
from app.schemas.supplier import SupplierCreate, SupplierResponse, SupplierUpdate
from app.services.audit import write_audit


router = APIRouter()


@router.get("", response_model=list[SupplierResponse])
def list_suppliers(tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> list[Supplier]:
    return list(db.scalars(select(Supplier).where(Supplier.tenant_id == tenant.id).order_by(Supplier.name)))


@router.post("", response_model=SupplierResponse, status_code=status.HTTP_201_CREATED)
def create_supplier(
    payload: SupplierCreate,
    tenant: Tenant = Depends(require_permission("suppliers:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Supplier:
    supplier = Supplier(tenant_id=tenant.id, **payload.model_dump())
    db.add(supplier)
    db.flush()
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Created supplier {supplier.name}", entity_type="suppliers", entity_id=supplier.id)
    db.commit()
    db.refresh(supplier)
    return supplier


@router.patch("/{supplier_id}", response_model=SupplierResponse)
def update_supplier(
    supplier_id: uuid.UUID,
    payload: SupplierUpdate,
    tenant: Tenant = Depends(require_permission("suppliers:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Supplier:
    supplier = db.scalar(select(Supplier).where(Supplier.id == supplier_id, Supplier.tenant_id == tenant.id))
    if not supplier:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Supplier not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(supplier, key, value)
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Updated supplier {supplier.name}", entity_type="suppliers", entity_id=supplier.id)
    db.commit()
    db.refresh(supplier)
    return supplier


@router.delete("/{supplier_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_supplier(
    supplier_id: uuid.UUID,
    tenant: Tenant = Depends(require_permission("suppliers:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    supplier = db.scalar(select(Supplier).where(Supplier.id == supplier_id, Supplier.tenant_id == tenant.id))
    if not supplier:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Supplier not found")
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Deleted supplier {supplier.name}", entity_type="suppliers", entity_id=supplier.id)
    db.delete(supplier)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Supplier is already used by purchases or inventory and cannot be deleted") from exc
