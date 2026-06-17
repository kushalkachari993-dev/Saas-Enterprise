from datetime import datetime, timezone

from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.config import settings
from app.models.commerce import NotificationLog
from app.models.job import Job
from app.services.jobs import enqueue_job, mark_job_failure, run_one_job


class FakeQueueRedis:
    def __init__(self):
        self.items = []

    def rpush(self, name, value):
        self.items.append((name, value))

    def lpop(self, name):
        for index, (queue_name, value) in enumerate(self.items):
            if queue_name == name:
                self.items.pop(index)
                return value
        return None


def isolate_job(db, job: Job) -> None:
    db.query(Job).filter(Job.id != job.id, Job.status.in_(["pending", "retry"])).update({Job.status: "succeeded"}, synchronize_session=False)
    db.flush()


def test_queue_notification_creates_job_and_worker_sends_it(client, register_tenant, unique_suffix):
    owner = register_tenant(f"jobs-{unique_suffix}")
    customer_response = client.post(
        "/customers",
        headers=owner["headers"],
        json={
            "name": "Job Customer",
            "phone": None,
            "email": f"job-customer-{unique_suffix}@example.com",
        },
    )
    assert customer_response.status_code == 201, customer_response.text

    notification_response = client.post(
        "/notifications",
        headers=owner["headers"],
        json={
            "channel": "whatsapp",
            "audience": "selected_customers",
            "message": "Worker test notification",
            "recipient_customer_ids": [customer_response.json()["id"]],
        },
    )
    assert notification_response.status_code == 201, notification_response.text
    notification_id = notification_response.json()["id"]

    approve_response = client.post(f"/notifications/{notification_id}/approve", headers=owner["headers"])
    assert approve_response.status_code == 200, approve_response.text

    queue_response = client.post(f"/notifications/{notification_id}/queue", headers=owner["headers"])
    assert queue_response.status_code == 200, queue_response.text
    assert queue_response.json()["status"] == "queued"

    with SessionLocal() as db:
        job = db.scalar(
            select(Job).where(
                Job.job_type == "send_notification",
                Job.payload["notification_id"].as_string() == notification_id,
            )
        )
        assert job is not None
        assert job.status == "pending"
        isolate_job(db, job)
        processed = run_one_job(db)
        assert processed is not None
        assert processed.status == "succeeded"

    notifications_response = client.get("/notifications", headers=owner["headers"])
    assert notifications_response.status_code == 200, notifications_response.text
    sent_notification = next(item for item in notifications_response.json() if item["id"] == notification_id)
    assert sent_notification["status"] == "sent"

    recipients_response = client.get(f"/notifications/{notification_id}/recipients", headers=owner["headers"])
    assert recipients_response.status_code == 200, recipients_response.text
    assert recipients_response.json()[0]["delivery_status"] == "sent"

    with SessionLocal() as db:
        log = db.scalar(select(NotificationLog).where(NotificationLog.notification_id == notification_id, NotificationLog.delivery_status == "sent"))
        assert log is not None
        assert log.provider_message_id.startswith("mock-whatsapp-")


def test_smtp_delivery_failure_marks_recipient_failed_and_retries(client, register_tenant, unique_suffix):
    original_provider = settings.notification_delivery_provider
    settings.notification_delivery_provider = "smtp"
    try:
        owner = register_tenant(f"smtp-fail-{unique_suffix}")
        customer_response = client.post(
            "/customers",
            headers=owner["headers"],
            json={"name": "No Email Customer", "phone": None, "email": None},
        )
        assert customer_response.status_code == 201, customer_response.text

        notification_response = client.post(
            "/notifications",
            headers=owner["headers"],
            json={
                "channel": "email",
                "audience": "selected_customers",
                "message": "SMTP failure test",
                "recipient_customer_ids": [customer_response.json()["id"]],
            },
        )
        assert notification_response.status_code == 201, notification_response.text
        notification_id = notification_response.json()["id"]
        assert client.post(f"/notifications/{notification_id}/approve", headers=owner["headers"]).status_code == 200
        assert client.post(f"/notifications/{notification_id}/queue", headers=owner["headers"]).status_code == 200

        with SessionLocal() as db:
            job = db.scalar(
                select(Job).where(
                    Job.job_type == "send_notification",
                    Job.payload["notification_id"].as_string() == notification_id,
                )
            )
            assert job is not None
            isolate_job(db, job)
            processed = run_one_job(db)
            assert processed is not None
            assert processed.status == "retry"
            assert "Recipient email is missing" in (processed.last_error or "")
            log = db.scalar(select(NotificationLog).where(NotificationLog.notification_id == notification_id, NotificationLog.delivery_status == "failed"))
            assert log is not None
            assert log.error_message == "Recipient email is missing"

        recipients_response = client.get(f"/notifications/{notification_id}/recipients", headers=owner["headers"])
        assert recipients_response.status_code == 200, recipients_response.text
        assert recipients_response.json()[0]["delivery_status"] == "failed"
    finally:
        settings.notification_delivery_provider = original_provider


def test_failed_job_retries_then_fails_after_max_attempts():
    with SessionLocal() as db:
        job = enqueue_job(
            db,
            job_type="unsupported_test_job",
            payload={},
            run_at=datetime.now(timezone.utc),
            max_attempts=2,
        )
        db.commit()
        isolate_job(db, job)
        db.commit()

        first = run_one_job(db)
        assert first is not None
        assert first.id == job.id
        assert first.status == "retry"
        assert first.attempts == 1
        first.run_at = datetime.now(timezone.utc)
        db.commit()

        second = run_one_job(db)
        assert second is not None
        assert second.id == job.id
        assert second.status == "failed"
        assert second.attempts == 2
        assert "Unsupported job type" in (second.last_error or "")


def test_mark_job_failure_uses_retry_until_max_attempts():
    with SessionLocal() as db:
        job = enqueue_job(db, job_type="test", payload={}, max_attempts=1)
        job.status = "running"
        job.attempts = 1
        mark_job_failure(db, job, "boom")
        assert job.status == "failed"
        assert job.last_error == "boom"
        db.rollback()


def test_redis_job_queue_signal_is_published(monkeypatch):
    fake_redis = FakeQueueRedis()
    monkeypatch.setattr(settings, "job_queue_backend", "redis")
    monkeypatch.setattr(settings, "job_queue_name", "test:jobs")
    monkeypatch.setattr("app.services.jobs.redis_client", lambda: fake_redis)
    try:
        with SessionLocal() as db:
            job = enqueue_job(db, job_type="test_signal", payload={}, max_attempts=1)
            assert fake_redis.items == [("test:jobs", str(job.id))]
            db.rollback()
    finally:
        monkeypatch.setattr(settings, "job_queue_backend", "database")
