import uuid
import csv
import io

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission
from app.api.customer_groups import ensure_group
from app.core.database import get_db
from app.core.plans import enforce_plan_limit
from app.models.commerce import Customer
from app.models.tenant import Tenant
from app.models.user import User
from app.schemas.customer import CustomerCreate, CustomerImportResponse, CustomerResponse, CustomerUpdate
from app.services.audit import write_audit


router = APIRouter()
CUSTOMER_CSV_FIELDS = ["name", "phone", "email", "location", "customer_type", "customer_group", "notification_preference", "notes"]


def normalize_optional(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    return value or None


@router.get("", response_model=list[CustomerResponse])
def list_customers(
    tenant: Tenant = Depends(require_permission("customers:write")),
    db: Session = Depends(get_db),
) -> list[Customer]:
    return list(db.scalars(select(Customer).where(Customer.tenant_id == tenant.id).order_by(Customer.created_at.desc())))


@router.get("/export")
def export_customers(
    tenant: Tenant = Depends(require_permission("customers:write")),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=CUSTOMER_CSV_FIELDS + ["payment_status", "is_active"])
    writer.writeheader()
    for customer in db.scalars(select(Customer).where(Customer.tenant_id == tenant.id).order_by(Customer.created_at.asc())):
        writer.writerow(
            {
                "name": customer.name,
                "phone": customer.phone or "",
                "email": customer.email or "",
                "location": customer.location or "",
                "customer_type": customer.customer_type,
                "customer_group": customer.customer_group,
                "notification_preference": customer.notification_preference,
                "notes": customer.notes or "",
                "payment_status": customer.payment_status,
                "is_active": str(customer.is_active).lower(),
            }
        )
    output.seek(0)
    filename = f"{tenant.slug}-customers.csv"
    return StreamingResponse(iter([output.getvalue()]), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@router.post("/import", response_model=CustomerImportResponse)
async def import_customers(
    file: UploadFile,
    tenant: Tenant = Depends(require_permission("customers:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Upload a CSV file")
    raw = await file.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="CSV must be UTF-8 encoded")

    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames or "name" not in reader.fieldnames:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="CSV must include a name column")

    existing_emails = {item.lower() for item in db.scalars(select(Customer.email).where(Customer.tenant_id == tenant.id, Customer.email.is_not(None))) if item}
    existing_phones = {item for item in db.scalars(select(Customer.phone).where(Customer.tenant_id == tenant.id, Customer.phone.is_not(None))) if item}
    seen_emails: set[str] = set()
    seen_phones: set[str] = set()
    errors = []
    created = 0

    for row_number, row in enumerate(reader, start=2):
        payload = {
            "name": normalize_optional(row.get("name")) or "",
            "phone": normalize_optional(row.get("phone")),
            "email": normalize_optional(row.get("email")),
            "location": normalize_optional(row.get("location")),
            "customer_type": normalize_optional(row.get("customer_type")) or "retail",
            "customer_group": normalize_optional(row.get("customer_group")) or "general",
            "notification_preference": normalize_optional(row.get("notification_preference")) or "whatsapp",
            "notes": normalize_optional(row.get("notes")),
        }
        row_errors = []
        try:
            validated = CustomerCreate(**payload)
        except ValidationError as exc:
            for error in exc.errors():
                row_errors.append({"row": row_number, "field": ".".join(str(part) for part in error["loc"]), "message": error["msg"]})
            errors.extend(row_errors)
            continue
        email_key = validated.email.lower() if validated.email else None
        phone_key = validated.phone
        if email_key and (email_key in existing_emails or email_key in seen_emails):
            errors.append({"row": row_number, "field": "email", "message": "Duplicate email in this tenant or file"})
            continue
        if phone_key and (phone_key in existing_phones or phone_key in seen_phones):
            errors.append({"row": row_number, "field": "phone", "message": "Duplicate phone in this tenant or file"})
            continue
        ensure_group(db, tenant, validated.customer_group)
        db.add(Customer(tenant_id=tenant.id, **validated.model_dump()))
        created += 1
        if email_key:
            seen_emails.add(email_key)
        if phone_key:
            seen_phones.add(phone_key)

    enforce_plan_limit(db, tenant, "customers", created)
    db.flush()
    if created:
        write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Imported {created} customer(s) from CSV", entity_type="customers", entity_id=None)
    db.commit()
    return {"created": created, "failed": len(errors), "errors": errors}


@router.post("", response_model=CustomerResponse, status_code=status.HTTP_201_CREATED)
def create_customer(
    payload: CustomerCreate,
    tenant: Tenant = Depends(require_permission("customers:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Customer:
    enforce_plan_limit(db, tenant, "customers")
    payload_data = payload.model_dump()
    ensure_group(db, tenant, payload_data["customer_group"])
    customer = Customer(tenant_id=tenant.id, **payload_data)
    db.add(customer)
    db.flush()
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Created customer {customer.name}", entity_type="customers", entity_id=customer.id)
    db.commit()
    db.refresh(customer)
    return customer


@router.patch("/{customer_id}", response_model=CustomerResponse)
def update_customer(
    customer_id: uuid.UUID,
    payload: CustomerUpdate,
    tenant: Tenant = Depends(require_permission("customers:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Customer:
    customer = db.scalar(select(Customer).where(Customer.id == customer_id, Customer.tenant_id == tenant.id))
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")
    payload_data = payload.model_dump(exclude_unset=True)
    if payload_data.get("customer_group"):
        ensure_group(db, tenant, payload_data["customer_group"])
    for key, value in payload_data.items():
        setattr(customer, key, value)
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Updated customer {customer.name}", entity_type="customers", entity_id=customer.id)
    db.commit()
    db.refresh(customer)
    return customer


@router.delete("/{customer_id}", response_model=CustomerResponse)
def deactivate_customer(
    customer_id: uuid.UUID,
    tenant: Tenant = Depends(require_permission("customers:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Customer:
    customer = db.scalar(select(Customer).where(Customer.id == customer_id, Customer.tenant_id == tenant.id))
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")
    customer.is_active = False
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Deactivated customer {customer.name}", entity_type="customers", entity_id=customer.id)
    db.commit()
    db.refresh(customer)
    return customer
