import uuid
from datetime import datetime, timezone

from fastapi import Cookie, Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.tenant import Tenant, TenantUser
from app.models.user import Role, User, UserSession


ROLE_PERMISSIONS: dict[str, set[str]] = {
    "business_owner": {"*"},
    "manager": {
        "team:manage",
        "customers:write",
        "products:write",
        "prices:write",
        "suppliers:write",
        "inventory:write",
        "purchases:write",
        "sales:write",
        "sales:dispatch",
        "payments:write",
        "notifications:write",
        "notifications:approve",
        "notifications:send",
        "audit:read",
        "backup:export",
    },
    "staff": {
        "customers:write",
        "products:write",
        "prices:write",
        "sales:write",
        "notifications:write",
    },
    "sales_executive": {
        "customers:write",
        "sales:write",
        "notifications:write",
    },
    "warehouse_operator": {
        "inventory:write",
        "purchases:write",
        "sales:dispatch",
    },
    "super_admin": {"*"},
}


def permissions_for_role(role: Role) -> set[str]:
    return ROLE_PERMISSIONS.get(role.key, set())


def has_permission(role: Role, permission: str) -> bool:
    permissions = permissions_for_role(role)
    return "*" in permissions or permission in permissions


def get_current_user(
    authorization: str | None = Header(default=None),
    auth_cookie: str | None = Cookie(default=None, alias=settings.auth_cookie_name),
    db: Session = Depends(get_db),
) -> User:
    token = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1]
    elif auth_cookie:
        token = auth_cookie
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing auth token")
    try:
        payload = decode_access_token(token)
        user_id = uuid.UUID(payload["sub"])
        session_id = uuid.UUID(payload["sid"])
    except (KeyError, ValueError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid bearer token")
    user = db.get(User, user_id)
    if not user or user.disabled_at:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User is disabled or missing")
    session = db.get(UserSession, session_id)
    if not session or session.user_id != user.id or session.revoked_at or session.expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session is expired or revoked")
    return user


def get_tenant_context(
    x_tenant_id: str | None = Header(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> tuple[Tenant, Role]:
    if current_user.is_platform_admin:
        if not x_tenant_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Super Admin must provide X-Tenant-Id")
        tenant = db.get(Tenant, uuid.UUID(x_tenant_id))
        if not tenant:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")
        admin_role = Role(key="super_admin", name="Super Admin")
        return tenant, admin_role

    statement = (
        select(Tenant, Role)
        .join(TenantUser, TenantUser.tenant_id == Tenant.id)
        .join(Role, Role.id == TenantUser.role_id)
        .where(TenantUser.user_id == current_user.id, TenantUser.disabled_at.is_(None))
    )
    if x_tenant_id:
        statement = statement.where(Tenant.id == uuid.UUID(x_tenant_id))

    row = db.execute(statement).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No access to this tenant")
    return row[0], row[1]


def require_tenant(
    context: tuple[Tenant, Role] = Depends(get_tenant_context),
) -> Tenant:
    return context[0]


def require_permission(permission: str):
    def dependency(context: tuple[Tenant, Role] = Depends(get_tenant_context)) -> Tenant:
        tenant, role = context
        if tenant.status == "suspended" or tenant.plan_status == "suspended":
            if permission not in {"audit:read", "backup:export"}:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Tenant plan is suspended")
        if not has_permission(role, permission):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=f"Permission required: {permission}")
        return tenant

    return dependency


def require_platform_admin(current_user: User = Depends(get_current_user)) -> User:
    if not current_user.is_platform_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Platform admin required")
    return current_user
