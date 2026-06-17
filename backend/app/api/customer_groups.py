import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission, require_tenant
from app.core.database import get_db
from app.models.commerce import Customer, CustomerGroup, Notification
from app.models.tenant import Tenant
from app.models.user import User
from app.schemas.customer_group import CustomerGroupAssign, CustomerGroupCreate, CustomerGroupResponse, CustomerGroupUpdate
from app.services.audit import write_audit


router = APIRouter()


def normalize_group_name(name: str) -> str:
    normalized = " ".join(name.strip().split())
    if not normalized:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Group name is required")
    return normalized


def group_response(db: Session, tenant: Tenant, group: CustomerGroup) -> dict:
    count = db.scalar(
        select(func.count())
        .select_from(Customer)
        .where(Customer.tenant_id == tenant.id, Customer.customer_group == group.name, Customer.is_active.is_(True))
    ) or 0
    return {
        "id": group.id,
        "name": group.name,
        "description": group.description,
        "is_active": group.is_active,
        "customer_count": count,
        "created_at": group.created_at,
    }


def get_group(db: Session, tenant: Tenant, group_id: uuid.UUID) -> CustomerGroup:
    group = db.scalar(select(CustomerGroup).where(CustomerGroup.id == group_id, CustomerGroup.tenant_id == tenant.id))
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer group not found")
    return group


def ensure_group(db: Session, tenant: Tenant, name: str) -> CustomerGroup:
    group_name = normalize_group_name(name)
    group = db.scalar(select(CustomerGroup).where(CustomerGroup.tenant_id == tenant.id, CustomerGroup.name == group_name))
    if group:
        return group
    group = CustomerGroup(tenant_id=tenant.id, name=group_name)
    db.add(group)
    db.flush()
    return group


def assert_group_can_archive(db: Session, tenant: Tenant, group: CustomerGroup) -> None:
    active_customer_count = db.scalar(select(func.count()).select_from(Customer).where(Customer.tenant_id == tenant.id, Customer.customer_group == group.name, Customer.is_active.is_(True))) or 0
    active_notification_count = db.scalar(select(func.count()).select_from(Notification).where(Notification.tenant_id == tenant.id, Notification.audience == "customer_group", Notification.customer_group == group.name, Notification.status.in_(["draft", "approved", "queued"]))) or 0
    if active_customer_count or active_notification_count:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Move customers and finish active notifications before archiving this group")


@router.get("", response_model=list[CustomerGroupResponse])
def list_customer_groups(tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> list[dict]:
    groups = list(db.scalars(select(CustomerGroup).where(CustomerGroup.tenant_id == tenant.id).order_by(CustomerGroup.is_active.desc(), CustomerGroup.name.asc())))
    if not groups:
        group = CustomerGroup(tenant_id=tenant.id, name="general", description="Default customer group")
        db.add(group)
        db.commit()
        db.refresh(group)
        groups = [group]
    return [group_response(db, tenant, group) for group in groups]


@router.post("", response_model=CustomerGroupResponse, status_code=status.HTTP_201_CREATED)
def create_customer_group(
    payload: CustomerGroupCreate,
    tenant: Tenant = Depends(require_permission("customers:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    group = CustomerGroup(tenant_id=tenant.id, name=normalize_group_name(payload.name), description=payload.description)
    db.add(group)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Customer group already exists")
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Created customer group {group.name}", entity_type="customer_groups", entity_id=group.id)
    db.commit()
    db.refresh(group)
    return group_response(db, tenant, group)


@router.patch("/{group_id}", response_model=CustomerGroupResponse)
def update_customer_group(
    group_id: uuid.UUID,
    payload: CustomerGroupUpdate,
    tenant: Tenant = Depends(require_permission("customers:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    group = get_group(db, tenant, group_id)
    old_name = group.name
    payload_data = payload.model_dump(exclude_unset=True)
    if "name" in payload_data and payload_data["name"] is not None:
        group.name = normalize_group_name(payload_data["name"])
    if "description" in payload_data:
        group.description = payload_data["description"]
    if "is_active" in payload_data and payload_data["is_active"] is not None:
        if group.is_active and payload_data["is_active"] is False:
            assert_group_can_archive(db, tenant, group)
        group.is_active = payload_data["is_active"]
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Customer group already exists")
    if group.name != old_name:
        db.query(Customer).filter(Customer.tenant_id == tenant.id, Customer.customer_group == old_name).update({Customer.customer_group: group.name}, synchronize_session=False)
        db.query(Notification).filter(Notification.tenant_id == tenant.id, Notification.customer_group == old_name).update({Notification.customer_group: group.name}, synchronize_session=False)
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Updated customer group {group.name}", entity_type="customer_groups", entity_id=group.id)
    db.commit()
    db.refresh(group)
    return group_response(db, tenant, group)


@router.post("/{group_id}/customers", response_model=CustomerGroupResponse)
def assign_customers_to_group(
    group_id: uuid.UUID,
    payload: CustomerGroupAssign,
    tenant: Tenant = Depends(require_permission("customers:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    group = get_group(db, tenant, group_id)
    if not group.is_active:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cannot assign customers to an archived group")
    found_ids = set(db.scalars(select(Customer.id).where(Customer.tenant_id == tenant.id, Customer.is_active.is_(True), Customer.id.in_(payload.customer_ids))))
    missing_ids = set(payload.customer_ids) - found_ids
    if missing_ids:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="One or more customers are not available in this tenant")
    db.query(Customer).filter(Customer.tenant_id == tenant.id, Customer.id.in_(payload.customer_ids)).update({Customer.customer_group: group.name}, synchronize_session=False)
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Moved {len(payload.customer_ids)} customer(s) to group {group.name}", entity_type="customer_groups", entity_id=group.id)
    db.commit()
    db.refresh(group)
    return group_response(db, tenant, group)


@router.delete("/{group_id}", response_model=CustomerGroupResponse)
def archive_customer_group(
    group_id: uuid.UUID,
    tenant: Tenant = Depends(require_permission("customers:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    group = get_group(db, tenant, group_id)
    assert_group_can_archive(db, tenant, group)
    group.is_active = False
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Archived customer group {group.name}", entity_type="customer_groups", entity_id=group.id)
    db.commit()
    db.refresh(group)
    return group_response(db, tenant, group)
