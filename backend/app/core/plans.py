from dataclasses import dataclass

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.commerce import AiInsight, Customer, Notification, Product
from app.models.tenant import Tenant, TenantUser


@dataclass(frozen=True)
class Plan:
    key: str
    name: str
    limits: dict[str, int | None]


PLANS: dict[str, Plan] = {
    "free": Plan(
        key="free",
        name="Free",
        limits={
            "customers": 50,
            "products": 25,
            "team_members": 3,
            "ai_generations": 30,
            "notifications": 100,
        },
    ),
    "starter": Plan(
        key="starter",
        name="Starter",
        limits={
            "customers": 500,
            "products": 100,
            "team_members": 10,
            "ai_generations": 300,
            "notifications": 2000,
        },
    ),
    "business": Plan(
        key="business",
        name="Business",
        limits={
            "customers": 5000,
            "products": 500,
            "team_members": 50,
            "ai_generations": 3000,
            "notifications": 50000,
        },
    ),
    "enterprise": Plan(
        key="enterprise",
        name="Enterprise",
        limits={
            "customers": None,
            "products": None,
            "team_members": None,
            "ai_generations": None,
            "notifications": None,
        },
    ),
}


USAGE_MODELS = {
    "customers": Customer,
    "products": Product,
    "team_members": TenantUser,
    "ai_generations": AiInsight,
    "notifications": Notification,
}


def plan_for_tenant(tenant: Tenant) -> Plan:
    return PLANS.get(tenant.plan_key, PLANS["free"])


def tenant_usage(db: Session, tenant: Tenant) -> dict[str, dict[str, int | None]]:
    plan = plan_for_tenant(tenant)
    output = {}
    for key, model in USAGE_MODELS.items():
        query = select(func.count()).select_from(model).where(model.tenant_id == tenant.id)
        if model is TenantUser:
            query = query.where(TenantUser.disabled_at.is_(None))
        used = db.scalar(query) or 0
        limit = plan.limits[key]
        output[key] = {
            "used": used,
            "limit": limit,
            "remaining": None if limit is None else max(limit - used, 0),
        }
    return output


def enforce_plan_limit(db: Session, tenant: Tenant, resource: str, increment: int = 1) -> None:
    plan = plan_for_tenant(tenant)
    limit = plan.limits.get(resource)
    if limit is None:
        return
    with db.no_autoflush:
        used = tenant_usage(db, tenant)[resource]["used"] or 0
    if used + increment > limit:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=f"{plan.name} plan limit reached for {resource}",
        )
