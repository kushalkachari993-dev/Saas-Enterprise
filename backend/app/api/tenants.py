from fastapi import APIRouter, Depends

from app.api.deps import get_tenant_context, permissions_for_role
from app.core.database import get_db
from app.core.plans import plan_for_tenant, tenant_usage
from app.models.tenant import Tenant
from app.models.user import Role
from app.schemas.tenant import TenantContextResponse, TenantResponse, TenantUsageResponse
from sqlalchemy.orm import Session


router = APIRouter()


@router.get("/current", response_model=TenantContextResponse)
def current_tenant(context: tuple[Tenant, Role] = Depends(get_tenant_context)) -> TenantContextResponse:
    tenant, role = context
    return TenantContextResponse(
        tenant=TenantResponse(
            id=str(tenant.id),
            business_name=tenant.business_name,
            slug=tenant.slug,
            industry=tenant.industry,
            status=tenant.status,
            plan_key=tenant.plan_key,
            plan_status=tenant.plan_status,
            trial_ends_at=tenant.trial_ends_at.isoformat() if tenant.trial_ends_at else None,
            contact_phone=tenant.contact_phone,
            whatsapp_phone=tenant.whatsapp_phone,
            location=tenant.location,
        ),
        role=role.name,
        permissions=sorted(permissions_for_role(role)),
    )


@router.get("/usage", response_model=TenantUsageResponse)
def usage(
    context: tuple[Tenant, Role] = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> TenantUsageResponse:
    tenant, _role = context
    plan = plan_for_tenant(tenant)
    return TenantUsageResponse(
        plan_key=plan.key,
        plan_name=plan.name,
        plan_status=tenant.plan_status,
        trial_ends_at=tenant.trial_ends_at.isoformat() if tenant.trial_ends_at else None,
        usage=tenant_usage(db, tenant),
    )
