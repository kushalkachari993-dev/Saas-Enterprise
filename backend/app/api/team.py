import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import ROLE_PERMISSIONS, get_current_user, permissions_for_role, require_permission, require_tenant
from app.core.database import get_db
from app.core.plans import enforce_plan_limit
from app.core.security import hash_password
from app.models.tenant import Tenant, TenantUser
from app.models.user import Role, User
from app.schemas.team import RoleResponse, TeamMemberCreate, TeamMemberResponse, TeamMemberRoleUpdate
from app.services.audit import write_audit


router = APIRouter()

ASSIGNABLE_ROLE_KEYS = {"manager", "staff", "sales_executive", "warehouse_operator"}


def get_or_create_role(db: Session, key: str) -> Role:
    role_names = {
        "manager": "Manager",
        "staff": "Staff",
        "sales_executive": "Sales Executive",
        "warehouse_operator": "Warehouse Operator",
    }
    if key not in role_names:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Role is not assignable")
    role = db.scalar(select(Role).where(Role.key == key))
    if role:
        return role
    role = Role(key=key, name=role_names[key])
    db.add(role)
    db.flush()
    return role


def member_response(member: TenantUser) -> TeamMemberResponse:
    return TeamMemberResponse(
        id=member.id,
        user_id=member.user.id,
        name=member.user.name,
        email=member.user.email,
        phone=member.user.phone,
        role_key=member.role.key,
        role_name=member.role.name,
        invitation_status=member.invitation_status,
        disabled_at=member.disabled_at,
        created_at=member.created_at,
    )


@router.get("/roles", response_model=list[RoleResponse])
def list_roles(tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> list[RoleResponse]:
    roles = list(db.scalars(select(Role).where(Role.key.in_(ASSIGNABLE_ROLE_KEYS)).order_by(Role.name)))
    existing_keys = {role.key for role in roles}
    for role_key in sorted(ASSIGNABLE_ROLE_KEYS - existing_keys):
        roles.append(get_or_create_role(db, role_key))
    db.commit()
    return [
        RoleResponse(
            key=role.key,
            name=role.name,
            permissions=sorted(permissions_for_role(role)),
        )
        for role in sorted(roles, key=lambda item: item.name)
        if role.key in ROLE_PERMISSIONS
    ]


@router.get("/members", response_model=list[TeamMemberResponse])
def list_members(tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> list[TeamMemberResponse]:
    members = list(
        db.scalars(
            select(TenantUser)
            .join(TenantUser.user)
            .join(TenantUser.role)
            .where(TenantUser.tenant_id == tenant.id)
            .order_by(TenantUser.created_at.desc())
        )
    )
    return [member_response(member) for member in members]


@router.post("/members", response_model=TeamMemberResponse, status_code=status.HTTP_201_CREATED)
def create_member(
    payload: TeamMemberCreate,
    tenant: Tenant = Depends(require_permission("team:manage")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TeamMemberResponse:
    enforce_plan_limit(db, tenant, "team_members")
    role = get_or_create_role(db, payload.role_key)
    if payload.phone:
        phone_user = db.scalar(select(User).where(User.phone == payload.phone))
        if phone_user and phone_user.email != str(payload.email):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Phone is already used by another user")

    user = db.scalar(select(User).where(User.email == str(payload.email)))
    if user:
        existing_membership = db.scalar(
            select(TenantUser).where(TenantUser.tenant_id == tenant.id, TenantUser.user_id == user.id)
        )
        if existing_membership:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="User is already a member of this tenant")
        user.name = payload.name
        user.phone = payload.phone
        user.password_hash = hash_password(payload.password)
        user.disabled_at = None
    else:
        user = User(
            name=payload.name,
            email=str(payload.email),
            phone=payload.phone,
            password_hash=hash_password(payload.password),
        )
        db.add(user)
        db.flush()

    member = TenantUser(
        tenant_id=tenant.id,
        user_id=user.id,
        role_id=role.id,
        invitation_status="active",
    )
    db.add(member)
    db.flush()
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Added team member {user.email}", entity_type="tenant_users", entity_id=member.id)
    db.commit()
    db.refresh(member)
    return member_response(member)


@router.patch("/members/{member_id}/role", response_model=TeamMemberResponse)
def update_member_role(
    member_id: uuid.UUID,
    payload: TeamMemberRoleUpdate,
    tenant: Tenant = Depends(require_permission("team:manage")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TeamMemberResponse:
    member = db.scalar(select(TenantUser).where(TenantUser.id == member_id, TenantUser.tenant_id == tenant.id))
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team member not found")
    role = get_or_create_role(db, payload.role_key)
    member.role_id = role.id
    member.disabled_at = None
    member.invitation_status = "active"
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Changed team member role to {role.name}", entity_type="tenant_users", entity_id=member.id)
    db.commit()
    db.refresh(member)
    return member_response(member)


@router.patch("/members/{member_id}/disable", response_model=TeamMemberResponse)
def disable_member(
    member_id: uuid.UUID,
    tenant: Tenant = Depends(require_permission("team:manage")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TeamMemberResponse:
    member = db.scalar(select(TenantUser).where(TenantUser.id == member_id, TenantUser.tenant_id == tenant.id))
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team member not found")
    if member.user_id == current_user.id:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="You cannot disable your own tenant membership")
    member.disabled_at = datetime.now(timezone.utc)
    member.invitation_status = "disabled"
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Disabled team member {member.user.email}", entity_type="tenant_users", entity_id=member.id)
    db.commit()
    db.refresh(member)
    return member_response(member)
