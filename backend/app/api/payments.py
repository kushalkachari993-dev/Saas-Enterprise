import uuid
from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission, require_tenant
from app.core.database import get_db
from app.models.commerce import Customer, Payment, Supplier
from app.models.tenant import Tenant
from app.models.user import User
from app.schemas.payment import PaymentCreate, PaymentResponse, PaymentSummaryResponse, PaymentUpdate
from app.services.audit import write_audit


router = APIRouter()


def computed_status(amount_due: Decimal, amount_paid: Decimal, due_date: date | None, explicit_status: str | None = None) -> str:
    if explicit_status:
        return explicit_status
    if amount_paid >= amount_due:
        return "paid"
    if due_date and due_date < date.today():
        return "overdue"
    if amount_paid > 0:
        return "partial"
    return "pending"


def ensure_party(db: Session, tenant_id: uuid.UUID, party_type: str, party_id: uuid.UUID) -> None:
    if party_type == "customer":
        exists = db.scalar(select(Customer.id).where(Customer.id == party_id, Customer.tenant_id == tenant_id))
    elif party_type == "supplier":
        exists = db.scalar(select(Supplier.id).where(Supplier.id == party_id, Supplier.tenant_id == tenant_id))
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="party_type must be customer or supplier")
    if not exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment party not found in this tenant")


@router.get("", response_model=list[PaymentResponse])
def list_payments(tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> list[Payment]:
    return list(db.scalars(select(Payment).where(Payment.tenant_id == tenant.id).order_by(Payment.created_at.desc())))


@router.get("/summary", response_model=PaymentSummaryResponse)
def payment_summary(tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> PaymentSummaryResponse:
    payments = list(db.scalars(select(Payment).where(Payment.tenant_id == tenant.id)))
    total_due = sum((payment.amount_due for payment in payments), Decimal("0"))
    total_paid = sum((payment.amount_paid for payment in payments), Decimal("0"))
    return PaymentSummaryResponse(
        total_due=total_due,
        total_paid=total_paid,
        total_pending=total_due - total_paid,
        overdue_count=len([payment for payment in payments if payment.status == "overdue"]),
        pending_count=len([payment for payment in payments if payment.status in {"pending", "partial", "overdue"}]),
    )


@router.post("", response_model=PaymentResponse, status_code=status.HTTP_201_CREATED)
def create_payment(
    payload: PaymentCreate,
    tenant: Tenant = Depends(require_permission("payments:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Payment:
    ensure_party(db, tenant.id, payload.party_type, payload.party_id)
    payment = Payment(
        tenant_id=tenant.id,
        **payload.model_dump(exclude={"status"}),
        status=computed_status(payload.amount_due, payload.amount_paid, payload.due_date, payload.status),
    )
    db.add(payment)
    db.flush()
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Created payment {payment.id}", entity_type="payments", entity_id=payment.id)
    db.commit()
    db.refresh(payment)
    return payment


@router.patch("/{payment_id}", response_model=PaymentResponse)
def update_payment(
    payment_id: uuid.UUID,
    payload: PaymentUpdate,
    tenant: Tenant = Depends(require_permission("payments:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Payment:
    payment = db.scalar(select(Payment).where(Payment.id == payment_id, Payment.tenant_id == tenant.id))
    if not payment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found")
    updates = payload.model_dump(exclude_unset=True)
    for key, value in updates.items():
        setattr(payment, key, value)
    if "status" not in updates:
        payment.status = computed_status(payment.amount_due, payment.amount_paid, payment.due_date)
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Updated payment {payment.id}", entity_type="payments", entity_id=payment.id)
    db.commit()
    db.refresh(payment)
    return payment


@router.delete("/{payment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_payment(
    payment_id: uuid.UUID,
    tenant: Tenant = Depends(require_permission("payments:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    payment = db.scalar(select(Payment).where(Payment.id == payment_id, Payment.tenant_id == tenant.id))
    if not payment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found")
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Deleted payment {payment.id}", entity_type="payments", entity_id=payment.id)
    db.delete(payment)
    db.commit()
