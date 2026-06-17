from datetime import datetime, timezone
from decimal import Decimal
from typing import Any
import json
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from sqlalchemy import Date, DateTime, Numeric, select
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Session

from app.api.auth import get_or_create_role
from app.api.deps import get_current_user, require_permission
from app.core.database import get_db
from app.models.audit import AuditLog
from app.models.commerce import (
    AiInsight,
    Customer,
    CustomerGroup,
    DailyPrice,
    InventoryBatch,
    Notification,
    NotificationLog,
    NotificationRecipient,
    NotificationTemplate,
    Payment,
    Product,
    PurchaseOrder,
    PurchaseOrderItem,
    SalesOrder,
    SalesOrderItem,
    StockMovement,
    Supplier,
)
from app.models.tenant import Tenant, TenantUser
from app.models.user import User
from app.services.audit import write_audit
from app.utils.slug import slugify


router = APIRouter()
BACKUP_FORMAT = "tradeos.tenant_backup.v1"

BACKUP_MODELS = {
    "customer_groups": CustomerGroup,
    "customers": Customer,
    "products": Product,
    "daily_prices": DailyPrice,
    "suppliers": Supplier,
    "inventory_batches": InventoryBatch,
    "stock_movements": StockMovement,
    "purchase_orders": PurchaseOrder,
    "purchase_order_items": PurchaseOrderItem,
    "sales_orders": SalesOrder,
    "sales_order_items": SalesOrderItem,
    "payments": Payment,
    "ai_insights": AiInsight,
    "notifications": Notification,
    "notification_templates": NotificationTemplate,
    "notification_recipients": NotificationRecipient,
    "notification_logs": NotificationLog,
    "audit_logs": AuditLog,
}

RESTORE_TABLES = [key for key in BACKUP_MODELS if key != "audit_logs"]
FK_TABLE_BY_COLUMN = {
    "product_id": "products",
    "supplier_id": "suppliers",
    "inventory_batch_id": "inventory_batches",
    "purchase_order_id": "purchase_orders",
    "sales_order_id": "sales_orders",
    "customer_id": "customers",
    "notification_id": "notifications",
    "ai_insight_id": "ai_insights",
}
USER_REFERENCE_COLUMNS = {"created_by", "actor_user_id"}


def row_to_dict(row: Any) -> dict[str, Any]:
    output = {}
    for attribute in row.__mapper__.column_attrs:
        key = attribute.key
        value = getattr(row, key)
        if isinstance(value, Decimal):
            value = str(value)
        elif isinstance(value, (datetime, uuid.UUID)):
            value = str(value)
        output["metadata" if key == "metadata_json" else key] = value
    return output


def tenant_payload(tenant: Tenant) -> dict[str, Any]:
    return {
        "id": str(tenant.id),
        "business_name": tenant.business_name,
        "slug": tenant.slug,
        "industry": tenant.industry,
        "status": tenant.status,
        "plan_key": tenant.plan_key,
        "plan_status": tenant.plan_status,
        "trial_ends_at": tenant.trial_ends_at.isoformat() if tenant.trial_ends_at else None,
        "logo_url": tenant.logo_url,
        "brand_color": tenant.brand_color,
        "contact_phone": tenant.contact_phone,
        "whatsapp_phone": tenant.whatsapp_phone,
        "location": tenant.location,
        "created_at": tenant.created_at.isoformat() if tenant.created_at else None,
    }


async def read_backup_file(file: UploadFile) -> dict[str, Any]:
    if not (file.filename or "").lower().endswith(".json"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Upload a JSON backup file")
    try:
        payload = json.loads((await file.read()).decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Backup file must be valid UTF-8 JSON")
    validate_backup_payload(payload)
    return payload


def validate_backup_payload(payload: dict[str, Any]) -> None:
    if not isinstance(payload, dict) or payload.get("format") != BACKUP_FORMAT:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported backup format")
    if not isinstance(payload.get("tenant"), dict) or not isinstance(payload.get("tables"), dict):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Backup is missing tenant or table data")
    missing_tables = [table for table in RESTORE_TABLES if table not in payload["tables"]]
    if missing_tables:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Backup is missing tables: {', '.join(missing_tables)}")


def unique_restore_slug(db: Session, source_slug: str, target_business_name: str | None = None) -> str:
    base = slugify(target_business_name or f"{source_slug}-restored")
    slug = base
    suffix = 2
    while db.scalar(select(Tenant).where(Tenant.slug == slug)):
        slug = f"{base}-{suffix}"
        suffix += 1
    return slug


def backup_preview(payload: dict[str, Any], db: Session, target_business_name: str | None = None) -> dict[str, Any]:
    tenant = payload["tenant"]
    source_slug = tenant.get("slug") or slugify(tenant.get("business_name") or "restored-tenant")
    source_slug_exists = db.scalar(select(Tenant).where(Tenant.slug == source_slug)) is not None
    target_slug = unique_restore_slug(db, source_slug, target_business_name)
    counts = {table: len(payload["tables"].get(table, [])) for table in RESTORE_TABLES}
    return {
        "format": payload["format"],
        "source_tenant": tenant,
        "restore_mode": "new_tenant",
        "target_business_name": target_business_name or f"{tenant.get('business_name', 'Restored Tenant')} Restored",
        "target_slug": target_slug,
        "source_slug_exists": source_slug_exists,
        "counts": counts,
        "skipped_tables": ["audit_logs"],
        "warnings": ["Audit logs from the source backup are not restored; new audit events are written for preview and restore."],
        "conflicts": {
            "source_slug": source_slug if source_slug_exists else None,
        },
    }


def convert_column_value(column, value: Any, *, id_map: dict[str, dict[str, uuid.UUID]], row: dict[str, Any], table_key: str, current_user: User) -> Any:
    if value is None:
        return None
    column_name = column.name
    if column_name in USER_REFERENCE_COLUMNS:
        return current_user.id
    if column_name == "party_id":
        party_type = row.get("party_type")
        if party_type == "customer" and str(value) in id_map.get("customers", {}):
            return id_map["customers"][str(value)]
        if party_type == "supplier" and str(value) in id_map.get("suppliers", {}):
            return id_map["suppliers"][str(value)]
    if column_name == "related_id":
        related_type = row.get("related_type")
        related_table = {"sales_order": "sales_orders", "purchase_order": "purchase_orders"}.get(related_type)
        if related_table and str(value) in id_map.get(related_table, {}):
            return id_map[related_table][str(value)]
    fk_table = FK_TABLE_BY_COLUMN.get(column_name)
    if fk_table and str(value) in id_map.get(fk_table, {}):
        return id_map[fk_table][str(value)]
    if isinstance(column.type, PgUUID):
        return uuid.UUID(str(value))
    if isinstance(column.type, Numeric):
        return Decimal(str(value))
    if isinstance(column.type, DateTime):
        return datetime.fromisoformat(str(value)) if value else None
    if isinstance(column.type, Date):
        return datetime.fromisoformat(str(value)).date() if "T" in str(value) else datetime.strptime(str(value), "%Y-%m-%d").date()
    return value


def restored_row_values(model, table_key: str, row: dict[str, Any], tenant_id: uuid.UUID, id_map: dict[str, dict[str, uuid.UUID]], current_user: User) -> dict[str, Any]:
    values: dict[str, Any] = {"tenant_id": tenant_id}
    for column in model.__table__.columns:
        key = column.key
        source_key = "metadata" if key == "metadata_json" else key
        if key in {"id", "tenant_id"}:
            continue
        if source_key not in row:
            continue
        values[key] = convert_column_value(column, row[source_key], id_map=id_map, row=row, table_key=table_key, current_user=current_user)
    return values


def create_restored_tenant(payload: dict[str, Any], db: Session, current_user: User, target_business_name: str | None = None) -> Tenant:
    source_tenant = payload["tenant"]
    business_name = target_business_name or f"{source_tenant.get('business_name', 'Restored Tenant')} Restored"
    tenant = Tenant(
        business_name=business_name,
        slug=unique_restore_slug(db, source_tenant.get("slug") or slugify(business_name), target_business_name),
        industry=source_tenant.get("industry") or "natural_rubber",
        status="active",
        logo_url=source_tenant.get("logo_url"),
        brand_color=source_tenant.get("brand_color") or "#1f7a4d",
        contact_phone=source_tenant.get("contact_phone"),
        whatsapp_phone=source_tenant.get("whatsapp_phone"),
        location=source_tenant.get("location"),
    )
    db.add(tenant)
    db.flush()

    owner_role = get_or_create_role(db, "business_owner", "Business Owner")
    db.add(TenantUser(tenant_id=tenant.id, user_id=current_user.id, role_id=owner_role.id))
    return tenant


def restore_tables(payload: dict[str, Any], db: Session, tenant: Tenant, current_user: User) -> dict[str, int]:
    id_map: dict[str, dict[str, uuid.UUID]] = {table: {} for table in RESTORE_TABLES}
    for table in RESTORE_TABLES:
        for row in payload["tables"].get(table, []):
            if row.get("id"):
                id_map[table][str(row["id"])] = uuid.uuid4()

    counts: dict[str, int] = {}
    for table in RESTORE_TABLES:
        model = BACKUP_MODELS[table]
        rows = payload["tables"].get(table, [])
        counts[table] = 0
        for row in rows:
            values = restored_row_values(model, table, row, tenant.id, id_map, current_user)
            values["id"] = id_map[table].get(str(row.get("id")), uuid.uuid4())
            db.add(model(**values))
            counts[table] += 1
        db.flush()
    return counts


@router.get("/tenant")
def export_tenant_backup(
    tenant: Tenant = Depends(require_permission("backup:export")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> JSONResponse:
    tables: dict[str, list[dict[str, Any]]] = {}
    for key, model in BACKUP_MODELS.items():
        rows = list(db.scalars(select(model).where(model.tenant_id == tenant.id).order_by(model.created_at.asc() if hasattr(model, "created_at") else model.id.asc())))
        tables[key] = [row_to_dict(row) for row in rows]

    exported_at = datetime.now(timezone.utc).isoformat()
    bundle = {
        "format": BACKUP_FORMAT,
        "exported_at": exported_at,
        "exported_by": {
            "id": str(current_user.id),
            "name": current_user.name,
            "email": current_user.email,
        },
        "tenant": tenant_payload(tenant),
        "counts": {key: len(value) for key, value in tables.items()},
        "tables": tables,
    }
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action="Exported tenant backup", entity_type="tenant_backups", entity_id=tenant.id, metadata={"format": bundle["format"], "counts": bundle["counts"]})
    db.commit()
    filename = f"{tenant.slug}-backup-{exported_at[:10]}.json"
    return JSONResponse(content=jsonable_encoder(bundle), headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@router.post("/tenant/restore/preview")
async def preview_tenant_restore(
    file: UploadFile = File(...),
    target_business_name: str | None = Form(default=None),
    tenant: Tenant = Depends(require_permission("backup:restore")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    payload = await read_backup_file(file)
    preview = backup_preview(payload, db, target_business_name)
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action="Previewed tenant backup restore", entity_type="tenant_backups", entity_id=tenant.id, metadata={"source_tenant": payload["tenant"].get("id"), "target_slug": preview["target_slug"]})
    db.commit()
    return preview


@router.post("/tenant/restore")
async def restore_tenant_backup(
    file: UploadFile = File(...),
    target_business_name: str | None = Form(default=None),
    tenant: Tenant = Depends(require_permission("backup:restore")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    payload = await read_backup_file(file)
    restored_tenant = create_restored_tenant(payload, db, current_user, target_business_name)
    counts = restore_tables(payload, db, restored_tenant, current_user)
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action="Restored tenant backup as new tenant", entity_type="tenant_backups", entity_id=restored_tenant.id, metadata={"source_tenant": payload["tenant"].get("id"), "restored_tenant": str(restored_tenant.id), "counts": counts})
    write_audit(db, tenant_id=restored_tenant.id, actor_user_id=current_user.id, action="Created tenant from backup restore", entity_type="tenants", entity_id=restored_tenant.id, metadata={"source_tenant": payload["tenant"].get("id"), "counts": counts})
    db.commit()
    return {
        "status": "restored",
        "restore_mode": "new_tenant",
        "tenant": tenant_payload(restored_tenant),
        "counts": counts,
        "skipped_tables": ["audit_logs"],
    }
