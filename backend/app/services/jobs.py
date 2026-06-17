import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.redis_client import redis_client
from app.models.commerce import Customer, Notification, NotificationLog, NotificationRecipient
from app.models.job import Job
from app.services.delivery import send_notification_message


SEND_NOTIFICATION_JOB = "send_notification"
RUNNABLE_STATUSES = ["pending", "retry"]


def publish_job_signal(job: Job) -> None:
    if settings.job_queue_backend != "redis":
        return
    redis = redis_client()
    if not redis:
        return
    redis.rpush(settings.job_queue_name, str(job.id))


def pop_job_signal() -> uuid.UUID | None:
    if settings.job_queue_backend != "redis":
        return None
    redis = redis_client()
    if not redis:
        return None
    raw_job_id = redis.lpop(settings.job_queue_name)
    if not raw_job_id:
        return None
    try:
        return uuid.UUID(str(raw_job_id))
    except ValueError:
        return None


def enqueue_job(
    db: Session,
    *,
    job_type: str,
    payload: dict[str, Any],
    tenant_id: uuid.UUID | None = None,
    run_at: datetime | None = None,
    max_attempts: int = 3,
) -> Job:
    job = Job(
        tenant_id=tenant_id,
        job_type=job_type,
        payload=payload,
        run_at=run_at or datetime.now(timezone.utc),
        max_attempts=max_attempts,
    )
    db.add(job)
    db.flush()
    publish_job_signal(job)
    return job


def enqueue_notification_job(db: Session, *, tenant_id: uuid.UUID, notification_id: uuid.UUID) -> Job:
    existing = db.scalar(
        select(Job).where(
            Job.tenant_id == tenant_id,
            Job.job_type == SEND_NOTIFICATION_JOB,
            Job.status.in_(["pending", "running", "retry"]),
            Job.payload["notification_id"].as_string() == str(notification_id),
        )
    )
    if existing:
        return existing
    return enqueue_job(
        db,
        tenant_id=tenant_id,
        job_type=SEND_NOTIFICATION_JOB,
        payload={"notification_id": str(notification_id)},
    )


def claim_job_by_id(db: Session, job_id: uuid.UUID, now: datetime | None = None) -> Job | None:
    now = now or datetime.now(timezone.utc)
    job = db.scalar(
        select(Job)
        .where(Job.id == job_id, Job.status.in_(RUNNABLE_STATUSES), Job.run_at <= now)
        .with_for_update(skip_locked=True)
        .limit(1)
    )
    if not job:
        return None
    job.status = "running"
    job.locked_at = now
    job.attempts += 1
    job.last_error = None
    db.flush()
    return job


def claim_next_due_db_job(db: Session, now: datetime | None = None) -> Job | None:
    now = now or datetime.now(timezone.utc)
    job = db.scalar(
        select(Job)
        .where(Job.status.in_(RUNNABLE_STATUSES), Job.run_at <= now)
        .order_by(Job.run_at.asc(), Job.created_at.asc())
        .with_for_update(skip_locked=True)
        .limit(1)
    )
    if not job:
        return None
    job.status = "running"
    job.locked_at = now
    job.attempts += 1
    job.last_error = None
    db.flush()
    return job


def claim_next_job(db: Session, now: datetime | None = None) -> Job | None:
    queued_job_id = pop_job_signal()
    if queued_job_id:
        job = claim_job_by_id(db, queued_job_id, now=now)
        if job:
            return job
    return claim_next_due_db_job(db, now=now)


def mark_job_success(db: Session, job: Job) -> None:
    job.status = "succeeded"
    job.locked_at = None
    job.last_error = None
    db.flush()


def mark_job_failure(db: Session, job: Job, error: Exception | str) -> None:
    message = str(error)[:1000]
    job.locked_at = None
    job.last_error = message
    if job.attempts >= job.max_attempts:
        job.status = "failed"
    else:
        job.status = "retry"
        job.run_at = datetime.now(timezone.utc) + timedelta(seconds=min(300, 2 ** job.attempts))
    db.flush()
    if job.status == "retry":
        publish_job_signal(job)


def process_send_notification_job(db: Session, job: Job) -> None:
    notification_id = uuid.UUID(job.payload["notification_id"])
    notification = db.scalar(
        select(Notification).where(
            Notification.id == notification_id,
            Notification.tenant_id == job.tenant_id,
        )
    )
    if not notification:
        raise ValueError("Notification not found")
    if notification.status == "sent":
        return
    if notification.status != "queued":
        raise ValueError("Notification must be queued before sending")

    recipients = list(
        db.scalars(
            select(NotificationRecipient).where(
                NotificationRecipient.tenant_id == notification.tenant_id,
                NotificationRecipient.notification_id == notification.id,
            )
        )
    )
    sent_at = datetime.now(timezone.utc)
    failures: list[str] = []
    for recipient in recipients:
        if recipient.delivery_status == "sent":
            continue
        customer = db.scalar(select(Customer).where(Customer.id == recipient.customer_id, Customer.tenant_id == notification.tenant_id))
        result = send_notification_message(
            channel=notification.channel,
            to_email=customer.email if customer else None,
            to_phone=customer.phone if customer else None,
            message=notification.message,
        )
        recipient.channel = notification.channel
        recipient.delivery_status = "sent" if result.ok else "failed"
        recipient.sent_at = sent_at if result.ok else None
        if not result.ok:
            failures.append(result.error_message or "Delivery failed")
        db.add(
            NotificationLog(
                tenant_id=notification.tenant_id,
                notification_id=notification.id,
                channel=notification.channel,
                delivery_status=recipient.delivery_status,
                provider_message_id=result.provider_message_id,
                error_message=result.error_message,
                sent_at=sent_at if result.ok else None,
            )
        )
    if not recipients:
        result = send_notification_message(channel=notification.channel, to_email=None, to_phone=None, message=notification.message)
        if not result.ok:
            failures.append(result.error_message or "Delivery failed")
        db.add(
            NotificationLog(
                tenant_id=notification.tenant_id,
                notification_id=notification.id,
                channel=notification.channel,
                delivery_status="sent" if result.ok else "failed",
                provider_message_id=result.provider_message_id,
                error_message=result.error_message,
                sent_at=sent_at if result.ok else None,
            )
        )
    if failures:
        raise ValueError("; ".join(failures))
    notification.status = "sent"
    db.flush()


def process_job(db: Session, job: Job) -> None:
    if job.job_type == SEND_NOTIFICATION_JOB:
        process_send_notification_job(db, job)
        return
    raise ValueError(f"Unsupported job type: {job.job_type}")


def run_one_job(db: Session) -> Job | None:
    job = claim_next_job(db)
    if not job:
        return None
    try:
        process_job(db, job)
        mark_job_success(db, job)
    except Exception as exc:
        mark_job_failure(db, job, exc)
        if job.job_type == SEND_NOTIFICATION_JOB and job.status == "failed":
            notification_id = job.payload.get("notification_id")
            if notification_id:
                notification = db.scalar(select(Notification).where(Notification.id == uuid.UUID(notification_id), Notification.tenant_id == job.tenant_id))
                if notification:
                    notification.status = "failed"
    db.commit()
    return job
