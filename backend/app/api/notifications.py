import uuid
from datetime import datetime, timezone
from decimal import Decimal
import re

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission, require_tenant
from app.core.ai_rate_limit import check_ai_rate_limit
from app.core.database import get_db
from app.models.commerce import AiInsight, Customer, DailyPrice, InventoryBatch, Notification, NotificationLog, NotificationRecipient, NotificationTemplate, Payment, Product, SalesOrder
from app.models.tenant import Tenant
from app.models.user import User
from app.schemas.notification import (
    AiGenerateRequest,
    AiInsightResponse,
    NotificationCreate,
    NotificationLogResponse,
    NotificationRecipientResponse,
    NotificationResponse,
    NotificationTemplateCreate,
    NotificationTemplatePreviewRequest,
    NotificationTemplatePreviewResponse,
    NotificationTemplateResponse,
    NotificationTemplateUpdate,
    NotificationUpdate,
)
from app.services.audit import write_audit
from app.services.ai import generate_ai_text
from app.services.jobs import enqueue_notification_job


router = APIRouter()
TEMPLATE_VARIABLE_RE = re.compile(r"{([a-zA-Z0-9_]+)}")


def notification_response(db: Session, notification: Notification) -> dict:
    recipient_ids = list(
        db.scalars(
            select(NotificationRecipient.customer_id).where(
                NotificationRecipient.tenant_id == notification.tenant_id,
                NotificationRecipient.notification_id == notification.id,
            )
        )
    )
    return {
        "id": notification.id,
        "channel": notification.channel,
        "audience": notification.audience,
        "customer_group": notification.customer_group,
        "message": notification.message,
        "status": notification.status,
        "ai_insight_id": notification.ai_insight_id,
        "recipient_count": len(recipient_ids),
        "recipient_customer_ids": recipient_ids,
        "created_at": notification.created_at,
    }


def require_approved(notification: Notification) -> None:
    if notification.status not in {"approved", "queued", "sent"}:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Approve notification before queueing or sending")


def normalize_template_name(name: str) -> str:
    normalized = " ".join(name.strip().split())
    if not normalized:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Template name is required")
    return normalized


def template_variables(db: Session, tenant: Tenant, customer_id: uuid.UUID | None = None) -> dict[str, str]:
    customer = db.scalar(select(Customer).where(Customer.id == customer_id, Customer.tenant_id == tenant.id)) if customer_id else None
    latest_price = db.scalar(select(DailyPrice).where(DailyPrice.tenant_id == tenant.id).order_by(DailyPrice.price_date.desc(), DailyPrice.created_at.desc()).limit(1))
    product = db.get(Product, latest_price.product_id) if latest_price else None
    payment = db.scalar(select(Payment).where(Payment.tenant_id == tenant.id, Payment.status.in_(["pending", "partial", "overdue"])).order_by(Payment.due_date.asc()).limit(1))
    due_amount = payment.amount_due - payment.amount_paid if payment else Decimal("0")
    return {
        "business_name": tenant.business_name,
        "business_phone": tenant.whatsapp_phone or tenant.contact_phone or "",
        "business_location": tenant.location or "",
        "customer_name": customer.name if customer else "Customer",
        "customer_phone": customer.phone or "" if customer else "",
        "customer_group": customer.customer_group if customer else "",
        "latest_product": product.name if product else "product",
        "latest_price": str(latest_price.price) if latest_price else "0",
        "price_date": latest_price.price_date.isoformat() if latest_price else "",
        "due_amount": str(due_amount),
        "due_date": payment.due_date.isoformat() if payment and payment.due_date else "",
    }


def render_template_body(body: str, variables: dict[str, str]) -> str:
    return TEMPLATE_VARIABLE_RE.sub(lambda match: variables.get(match.group(1), match.group(0)), body)


def selected_customer_ids(db: Session, tenant: Tenant, audience: str, requested_ids: list[uuid.UUID], customer_group: str | None = None) -> list[uuid.UUID]:
    if audience == "all_customers":
        return list(db.scalars(select(Customer.id).where(Customer.tenant_id == tenant.id, Customer.is_active.is_(True))))
    if audience == "customer_group":
        group = (customer_group or "").strip()
        if not group:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Select a customer group")
        return list(db.scalars(select(Customer.id).where(Customer.tenant_id == tenant.id, Customer.is_active.is_(True), Customer.customer_group == group)))
    if audience != "selected_customers":
        return []
    if not requested_ids:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Select at least one customer")
    found_ids = set(db.scalars(select(Customer.id).where(Customer.tenant_id == tenant.id, Customer.is_active.is_(True), Customer.id.in_(requested_ids))))
    missing_ids = set(requested_ids) - found_ids
    if missing_ids:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="One or more selected customers are not available in this tenant")
    return list(dict.fromkeys(requested_ids))


def replace_recipients(db: Session, tenant: Tenant, notification: Notification, customer_ids: list[uuid.UUID]) -> None:
    existing = list(db.scalars(select(NotificationRecipient).where(NotificationRecipient.tenant_id == tenant.id, NotificationRecipient.notification_id == notification.id)))
    for recipient in existing:
        db.delete(recipient)
    db.flush()
    for customer_id in customer_ids:
        db.add(
            NotificationRecipient(
                tenant_id=tenant.id,
                notification_id=notification.id,
                customer_id=customer_id,
                channel=notification.channel,
                delivery_status=notification.status if notification.status in {"approved", "queued", "sent"} else "draft",
                sent_at=datetime.now(timezone.utc) if notification.status == "sent" else None,
            )
        )


def ensure_recipients(db: Session, tenant: Tenant, notification: Notification) -> list[NotificationRecipient]:
    recipients = list(db.scalars(select(NotificationRecipient).where(NotificationRecipient.tenant_id == tenant.id, NotificationRecipient.notification_id == notification.id)))
    if recipients or notification.audience not in {"all_customers", "customer_group"}:
        return recipients
    replace_recipients(db, tenant, notification, selected_customer_ids(db, tenant, notification.audience, [], notification.customer_group))
    db.flush()
    return list(db.scalars(select(NotificationRecipient).where(NotificationRecipient.tenant_id == tenant.id, NotificationRecipient.notification_id == notification.id)))


def build_ai_message(db: Session, tenant: Tenant, insight_type: str) -> str:
    latest_price = db.scalar(select(DailyPrice).where(DailyPrice.tenant_id == tenant.id).order_by(DailyPrice.price_date.desc(), DailyPrice.created_at.desc()).limit(1))
    product = db.get(Product, latest_price.product_id) if latest_price else None
    pending_payment = db.scalar(select(Payment).where(Payment.tenant_id == tenant.id, Payment.status.in_(["pending", "partial", "overdue"])).order_by(Payment.due_date.asc()).limit(1))
    batches = list(db.scalars(select(InventoryBatch).where(InventoryBatch.tenant_id == tenant.id)))
    sales_count = db.scalar(select(func.count()).select_from(SalesOrder).where(SalesOrder.tenant_id == tenant.id)) or 0
    customer_count = len(list(db.scalars(select(Customer.id).where(Customer.tenant_id == tenant.id, Customer.is_active.is_(True)))))

    if insight_type == "price_message" and latest_price and product:
        diff = latest_price.price - (latest_price.previous_price or latest_price.price)
        trend = "unchanged" if diff == 0 else f"up by INR {abs(diff)}" if diff > 0 else f"down by INR {abs(diff)}"
        fallback = f"Today {product.name} price is INR {latest_price.price}/{product.unit_type}. Price is {trend} compared with previous rate. Contact {tenant.whatsapp_phone or tenant.contact_phone or 'us'} to place your order."
    elif insight_type == "payment_reminder" and pending_payment:
        pending = pending_payment.amount_due - pending_payment.amount_paid
        fallback = f"Payment reminder from {tenant.business_name}: INR {pending} is pending and due on {pending_payment.due_date or 'the agreed date'}. Please complete payment or contact us for details."
    elif insight_type == "low_stock_alert":
        low = []
        products = {p.id: p for p in db.scalars(select(Product).where(Product.tenant_id == tenant.id))}
        for product_id, product in products.items():
            total = sum((b.quantity - b.reserved_quantity - b.damaged_quantity for b in batches if b.product_id == product_id), Decimal("0"))
            if total <= 100:
                low.append(f"{product.name}: {total} {product.unit_type}")
        fallback = f"Low stock alert for {tenant.business_name}: " + (", ".join(low) if low else "all tracked products currently have sufficient stock.")
    else:
        fallback = f"{tenant.business_name} summary: {customer_count} active customers, {sales_count} sales orders, latest price data available for {product.name if product else 'products'}. Review pending payments and stock before dispatch planning."

    instructions = (
        "You generate concise business messages for a multi-tenant trading SaaS. "
        "Write in clear professional English, avoid unsupported claims, and keep the message ready for WhatsApp, SMS, or email. "
        "Do not mention that you are an AI model."
    )
    input_text = (
        f"Business: {tenant.business_name}\n"
        f"Location: {tenant.location or 'not set'}\n"
        f"Contact: {tenant.whatsapp_phone or tenant.contact_phone or 'not set'}\n"
        f"Insight type: {insight_type}\n"
        f"Active customers: {customer_count}\n"
        f"Sales orders: {sales_count}\n"
        f"Latest product: {product.name if product else 'not available'}\n"
        f"Latest price: {latest_price.price if latest_price else 'not available'}\n"
        f"Pending payment amount: {(pending_payment.amount_due - pending_payment.amount_paid) if pending_payment else 'not available'}\n"
        f"Fallback draft: {fallback}\n"
        "Return only the final message text."
    )
    generated_text, _provider = generate_ai_text(instructions=instructions, input_text=input_text, fallback_text=fallback)
    return generated_text


@router.post("/ai/generate", response_model=AiInsightResponse, status_code=status.HTTP_201_CREATED)
def generate_ai_message(
    payload: AiGenerateRequest,
    tenant: Tenant = Depends(require_permission("notifications:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AiInsight:
    check_ai_rate_limit(tenant=tenant, user=current_user)
    insight = AiInsight(tenant_id=tenant.id, insight_type=payload.insight_type, generated_text=build_ai_message(db, tenant, payload.insight_type))
    db.add(insight)
    db.flush()
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Generated AI {payload.insight_type}", entity_type="ai_insights", entity_id=insight.id)
    db.commit()
    db.refresh(insight)
    return insight


@router.get("/ai/insights", response_model=list[AiInsightResponse])
def list_ai_insights(tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> list[AiInsight]:
    return list(db.scalars(select(AiInsight).where(AiInsight.tenant_id == tenant.id).order_by(AiInsight.created_at.desc())))


@router.get("/templates", response_model=list[NotificationTemplateResponse])
def list_templates(tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> list[NotificationTemplate]:
    return list(db.scalars(select(NotificationTemplate).where(NotificationTemplate.tenant_id == tenant.id).order_by(NotificationTemplate.is_active.desc(), NotificationTemplate.created_at.desc())))


@router.post("/templates", response_model=NotificationTemplateResponse, status_code=status.HTTP_201_CREATED)
def create_template(payload: NotificationTemplateCreate, tenant: Tenant = Depends(require_permission("notifications:write")), current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> NotificationTemplate:
    template = NotificationTemplate(tenant_id=tenant.id, created_by=current_user.id, **{**payload.model_dump(), "name": normalize_template_name(payload.name)})
    db.add(template)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Notification template already exists")
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Created notification template {template.name}", entity_type="notification_templates", entity_id=template.id)
    db.commit()
    db.refresh(template)
    return template


@router.post("/templates/preview", response_model=NotificationTemplatePreviewResponse)
def preview_template(payload: NotificationTemplatePreviewRequest, tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> dict:
    variables = template_variables(db, tenant, payload.customer_id)
    return {"rendered_message": render_template_body(payload.body, variables), "variables": variables}


@router.patch("/templates/{template_id}", response_model=NotificationTemplateResponse)
def update_template(template_id: uuid.UUID, payload: NotificationTemplateUpdate, tenant: Tenant = Depends(require_permission("notifications:write")), db: Session = Depends(get_db)) -> NotificationTemplate:
    template = db.scalar(select(NotificationTemplate).where(NotificationTemplate.id == template_id, NotificationTemplate.tenant_id == tenant.id))
    if not template:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification template not found")
    payload_data = payload.model_dump(exclude_unset=True)
    if "name" in payload_data and payload_data["name"] is not None:
        payload_data["name"] = normalize_template_name(payload_data["name"])
    for key, value in payload_data.items():
        setattr(template, key, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Notification template already exists")
    db.refresh(template)
    return template


@router.delete("/templates/{template_id}", response_model=NotificationTemplateResponse)
def archive_template(template_id: uuid.UUID, tenant: Tenant = Depends(require_permission("notifications:write")), db: Session = Depends(get_db)) -> NotificationTemplate:
    template = db.scalar(select(NotificationTemplate).where(NotificationTemplate.id == template_id, NotificationTemplate.tenant_id == tenant.id))
    if not template:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification template not found")
    template.is_active = False
    db.commit()
    db.refresh(template)
    return template


@router.get("", response_model=list[NotificationResponse])
def list_notifications(tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> list[dict]:
    notifications = list(db.scalars(select(Notification).where(Notification.tenant_id == tenant.id).order_by(Notification.created_at.desc())))
    return [notification_response(db, notification) for notification in notifications]


@router.post("", response_model=NotificationResponse, status_code=status.HTTP_201_CREATED)
def create_notification(payload: NotificationCreate, tenant: Tenant = Depends(require_permission("notifications:write")), current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    payload_data = payload.model_dump(exclude={"recipient_customer_ids"})
    notification = Notification(tenant_id=tenant.id, created_by=current_user.id, **payload_data)
    db.add(notification)
    db.flush()
    replace_recipients(db, tenant, notification, selected_customer_ids(db, tenant, notification.audience, payload.recipient_customer_ids, notification.customer_group))
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action="Created notification draft", entity_type="notifications", entity_id=notification.id)
    db.commit()
    db.refresh(notification)
    return notification_response(db, notification)


@router.get("/logs", response_model=list[NotificationLogResponse])
def list_logs(tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> list[NotificationLog]:
    return list(db.scalars(select(NotificationLog).where(NotificationLog.tenant_id == tenant.id).order_by(NotificationLog.created_at.desc())))


@router.get("/{notification_id}/recipients", response_model=list[NotificationRecipientResponse])
def list_recipients(notification_id: uuid.UUID, tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> list[NotificationRecipient]:
    notification = db.scalar(select(Notification).where(Notification.id == notification_id, Notification.tenant_id == tenant.id))
    if not notification:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    return list(db.scalars(select(NotificationRecipient).where(NotificationRecipient.tenant_id == tenant.id, NotificationRecipient.notification_id == notification_id).order_by(NotificationRecipient.created_at.desc())))


@router.patch("/{notification_id}", response_model=NotificationResponse)
def update_notification(notification_id: uuid.UUID, payload: NotificationUpdate, tenant: Tenant = Depends(require_permission("notifications:write")), db: Session = Depends(get_db)) -> dict:
    notification = db.scalar(select(Notification).where(Notification.id == notification_id, Notification.tenant_id == tenant.id))
    if not notification:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    payload_data = payload.model_dump(exclude_unset=True, exclude={"recipient_customer_ids"})
    for key, value in payload_data.items():
        setattr(notification, key, value)
    if "channel" in payload_data:
        for recipient in db.scalars(select(NotificationRecipient).where(NotificationRecipient.tenant_id == tenant.id, NotificationRecipient.notification_id == notification.id)):
            recipient.channel = notification.channel
    if payload.recipient_customer_ids is not None or "audience" in payload_data or "customer_group" in payload_data:
        replace_recipients(db, tenant, notification, selected_customer_ids(db, tenant, notification.audience, payload.recipient_customer_ids or [], notification.customer_group))
    db.commit()
    db.refresh(notification)
    return notification_response(db, notification)


@router.post("/{notification_id}/approve", response_model=NotificationResponse)
def approve_notification(notification_id: uuid.UUID, tenant: Tenant = Depends(require_permission("notifications:approve")), current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    notification = db.scalar(select(Notification).where(Notification.id == notification_id, Notification.tenant_id == tenant.id))
    if not notification:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    if notification.status in {"queued", "sent"}:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Queued or sent notifications cannot be approved again")
    ensure_recipients(db, tenant, notification)
    notification.status = "approved"
    for recipient in db.scalars(select(NotificationRecipient).where(NotificationRecipient.tenant_id == tenant.id, NotificationRecipient.notification_id == notification.id)):
        recipient.delivery_status = "approved"
        recipient.channel = notification.channel
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action="Approved notification", entity_type="notifications", entity_id=notification.id)
    db.commit()
    db.refresh(notification)
    return notification_response(db, notification)


@router.post("/{notification_id}/queue", response_model=NotificationResponse)
def queue_notification(notification_id: uuid.UUID, tenant: Tenant = Depends(require_permission("notifications:send")), db: Session = Depends(get_db)) -> dict:
    notification = db.scalar(select(Notification).where(Notification.id == notification_id, Notification.tenant_id == tenant.id))
    if not notification:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    require_approved(notification)
    recipients = ensure_recipients(db, tenant, notification)
    notification.status = "queued"
    for recipient in recipients:
        recipient.delivery_status = "queued"
        recipient.channel = notification.channel
        db.add(NotificationLog(tenant_id=tenant.id, notification_id=notification.id, channel=notification.channel, delivery_status="queued"))
    if not recipients:
        db.add(NotificationLog(tenant_id=tenant.id, notification_id=notification.id, channel=notification.channel, delivery_status="queued"))
    enqueue_notification_job(db, tenant_id=tenant.id, notification_id=notification.id)
    db.commit()
    db.refresh(notification)
    return notification_response(db, notification)


@router.post("/{notification_id}/retry-failed", response_model=NotificationResponse)
def retry_failed_notification(
    notification_id: uuid.UUID,
    tenant: Tenant = Depends(require_permission("notifications:send")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    notification = db.scalar(select(Notification).where(Notification.id == notification_id, Notification.tenant_id == tenant.id))
    if not notification:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    if notification.status != "failed":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Only failed notifications can be retried")

    failed_recipients = list(
        db.scalars(
            select(NotificationRecipient).where(
                NotificationRecipient.tenant_id == tenant.id,
                NotificationRecipient.notification_id == notification.id,
                NotificationRecipient.delivery_status == "failed",
            )
        )
    )
    if not failed_recipients:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Notification has no failed recipients to retry")

    notification.status = "queued"
    for recipient in failed_recipients:
        recipient.delivery_status = "queued"
        recipient.sent_at = None
        db.add(NotificationLog(tenant_id=tenant.id, notification_id=notification.id, channel=notification.channel, delivery_status="queued"))
    enqueue_notification_job(db, tenant_id=tenant.id, notification_id=notification.id)
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action="Retried failed notification recipients", entity_type="notifications", entity_id=notification.id)
    db.commit()
    db.refresh(notification)
    return notification_response(db, notification)


@router.post("/{notification_id}/mark-sent", response_model=NotificationResponse)
def mark_sent(notification_id: uuid.UUID, tenant: Tenant = Depends(require_permission("notifications:send")), db: Session = Depends(get_db)) -> dict:
    notification = db.scalar(select(Notification).where(Notification.id == notification_id, Notification.tenant_id == tenant.id))
    if not notification:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    require_approved(notification)
    recipients = ensure_recipients(db, tenant, notification)
    notification.status = "sent"
    sent_at = datetime.now(timezone.utc)
    for recipient in recipients:
        recipient.delivery_status = "sent"
        recipient.channel = notification.channel
        recipient.sent_at = sent_at
        db.add(NotificationLog(tenant_id=tenant.id, notification_id=notification.id, channel=notification.channel, delivery_status="sent", sent_at=sent_at))
    if not recipients:
        db.add(NotificationLog(tenant_id=tenant.id, notification_id=notification.id, channel=notification.channel, delivery_status="sent", sent_at=sent_at))
    db.commit()
    db.refresh(notification)
    return notification_response(db, notification)
