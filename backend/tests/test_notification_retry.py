import uuid

import pytest
from sqlalchemy import select

from app.core.database import SessionLocal
from app.models.commerce import Notification, NotificationRecipient
from app.models.job import Job


pytestmark = pytest.mark.api


def test_failed_notification_can_retry_only_failed_recipients(client, register_tenant, unique_suffix):
    owner = register_tenant(f"notification-retry-{unique_suffix}")
    customer_response = client.post(
        "/customers",
        headers=owner["headers"],
        json={"name": "Retry Customer", "email": f"retry-{unique_suffix}@example.com"},
    )
    assert customer_response.status_code == 201, customer_response.text

    create_response = client.post(
        "/notifications",
        headers=owner["headers"],
        json={
            "channel": "email",
            "audience": "selected_customers",
            "message": "Retry this delivery",
            "recipient_customer_ids": [customer_response.json()["id"]],
        },
    )
    assert create_response.status_code == 201, create_response.text
    notification_id = create_response.json()["id"]
    assert client.post(f"/notifications/{notification_id}/approve", headers=owner["headers"]).status_code == 200
    assert client.post(f"/notifications/{notification_id}/queue", headers=owner["headers"]).status_code == 200

    notification_uuid = uuid.UUID(notification_id)
    with SessionLocal() as db:
        notification = db.get(Notification, notification_uuid)
        notification.status = "failed"
        recipient = db.scalar(select(NotificationRecipient).where(NotificationRecipient.notification_id == notification_uuid))
        recipient.delivery_status = "failed"
        queued_job = db.scalar(select(Job).where(Job.payload["notification_id"].as_string() == notification_id, Job.status == "pending"))
        queued_job.status = "failed"
        db.commit()

    retry_response = client.post(f"/notifications/{notification_id}/retry-failed", headers=owner["headers"])
    assert retry_response.status_code == 200, retry_response.text
    assert retry_response.json()["status"] == "queued"

    with SessionLocal() as db:
        recipient = db.scalar(select(NotificationRecipient).where(NotificationRecipient.notification_id == notification_uuid))
        assert recipient.delivery_status == "queued"
        pending_job = db.scalar(select(Job).where(Job.payload["notification_id"].as_string() == notification_id, Job.status == "pending"))
        assert pending_job is not None
