from datetime import date, datetime, time

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import require_permission
from app.core.database import get_db
from app.models.audit import AuditLog
from app.models.tenant import Tenant
from app.models.user import User
from app.schemas.audit import AuditLogResponse, AuditLogSummaryResponse


router = APIRouter()


def audit_query(tenant: Tenant, action: str | None = None, entity_type: str | None = None, date_from: date | None = None, date_to: date | None = None):
    statement = select(AuditLog, User.name, User.email).outerjoin(User, User.id == AuditLog.actor_user_id).where(AuditLog.tenant_id == tenant.id)
    if action:
        statement = statement.where(AuditLog.action.ilike(f"%{action}%"))
    if entity_type:
        statement = statement.where(AuditLog.entity_type == entity_type)
    if date_from:
        statement = statement.where(AuditLog.created_at >= datetime.combine(date_from, time.min))
    if date_to:
        statement = statement.where(AuditLog.created_at <= datetime.combine(date_to, time.max))
    return statement


def audit_response(row) -> dict:
    log, actor_name, actor_email = row
    return {
        "id": log.id,
        "tenant_id": log.tenant_id,
        "actor_user_id": log.actor_user_id,
        "actor_name": actor_name,
        "actor_email": actor_email,
        "action": log.action,
        "entity_type": log.entity_type,
        "entity_id": log.entity_id,
        "metadata": log.metadata_json,
        "created_at": log.created_at,
    }


@router.get("", response_model=list[AuditLogResponse])
def list_audit_logs(
    tenant: Tenant = Depends(require_permission("audit:read")),
    db: Session = Depends(get_db),
    action: str | None = None,
    entity_type: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    limit: int = Query(default=100, ge=1, le=500),
) -> list[dict]:
    rows = db.execute(audit_query(tenant, action, entity_type, date_from, date_to).order_by(AuditLog.created_at.desc()).limit(limit)).all()
    return [audit_response(row) for row in rows]


@router.get("/summary", response_model=AuditLogSummaryResponse)
def audit_summary(tenant: Tenant = Depends(require_permission("audit:read")), db: Session = Depends(get_db)) -> dict:
    total = db.scalar(select(func.count()).select_from(AuditLog).where(AuditLog.tenant_id == tenant.id)) or 0
    rows = db.execute(
        select(AuditLog.entity_type, func.count())
        .where(AuditLog.tenant_id == tenant.id)
        .group_by(AuditLog.entity_type)
    ).all()
    return {"total": total, "by_entity_type": {entity_type or "unknown": count for entity_type, count in rows}}
