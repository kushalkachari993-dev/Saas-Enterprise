import smtplib
import uuid
from dataclasses import dataclass
from email.message import EmailMessage

from app.core.config import settings


@dataclass
class DeliveryResult:
    ok: bool
    provider_message_id: str | None = None
    error_message: str | None = None


def send_notification_message(*, channel: str, to_email: str | None, to_phone: str | None, message: str) -> DeliveryResult:
    provider = settings.notification_delivery_provider.lower()
    if provider == "mock":
        destination = to_email if channel == "email" else to_phone or to_email
        return DeliveryResult(ok=True, provider_message_id=f"mock-{channel}-{destination or uuid.uuid4()}")
    if provider == "smtp":
        return send_email(to_email=to_email, message=message)
    return DeliveryResult(ok=False, error_message=f"Unsupported delivery provider: {settings.notification_delivery_provider}")


def send_email(*, to_email: str | None, message: str) -> DeliveryResult:
    if not to_email:
        return DeliveryResult(ok=False, error_message="Recipient email is missing")
    if not settings.smtp_host or not settings.smtp_from_email:
        return DeliveryResult(ok=False, error_message="SMTP host/from email is not configured")

    email = EmailMessage()
    email["From"] = settings.smtp_from_email
    email["To"] = to_email
    email["Subject"] = "TradeOS notification"
    email.set_content(message)

    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=settings.smtp_timeout_seconds) as smtp:
            if settings.smtp_use_tls:
                smtp.starttls()
            if settings.smtp_username and settings.smtp_password:
                smtp.login(settings.smtp_username, settings.smtp_password)
            response = smtp.send_message(email)
    except Exception as exc:
        return DeliveryResult(ok=False, error_message=str(exc)[:500])
    if response:
        return DeliveryResult(ok=False, error_message=str(response)[:500])
    return DeliveryResult(ok=True, provider_message_id=f"smtp-{uuid.uuid4()}")
