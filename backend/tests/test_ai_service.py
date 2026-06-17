import pytest

from app.core.config import settings
from app.core.ai_rate_limit import AiRateLimitExceeded, check_ai_rate_limit, reset_ai_rate_limiters
from app.services import ai


def test_extract_openai_output_text_field():
    assert ai._extract_openai_text({"output_text": " Hello "}) == "Hello"


def test_extract_openai_nested_output_text():
    payload = {
        "output": [
            {
                "content": [
                    {"type": "output_text", "text": "Line one"},
                    {"type": "output_text", "text": "Line two"},
                ]
            }
        ]
    }
    assert ai._extract_openai_text(payload) == "Line one\nLine two"


def test_mock_provider_returns_fallback(monkeypatch):
    monkeypatch.setattr(settings, "ai_provider", "mock")
    text, provider = ai.generate_ai_text(
        instructions="test",
        input_text="test",
        fallback_text="fallback",
    )
    assert text == "fallback"
    assert provider == "mock"


def test_openai_failure_falls_back_in_development(monkeypatch):
    monkeypatch.setattr(settings, "environment", "development")
    monkeypatch.setattr(settings, "ai_provider", "openai")

    def fail(*, instructions: str, input_text: str) -> str:
        raise ai.AiProviderError("boom")

    monkeypatch.setattr(ai, "generate_openai_text", fail)
    text, provider = ai.generate_ai_text(
        instructions="test",
        input_text="test",
        fallback_text="fallback",
    )
    assert text == "fallback"
    assert provider == "mock_fallback"


def test_openai_failure_raises_in_production(monkeypatch):
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "ai_provider", "openai")

    def fail(*, instructions: str, input_text: str) -> str:
        raise ai.AiProviderError("boom")

    monkeypatch.setattr(ai, "generate_openai_text", fail)
    with pytest.raises(ai.AiProviderError):
        ai.generate_ai_text(
            instructions="test",
            input_text="test",
            fallback_text="fallback",
        )


class DummyTenant:
    id = "tenant-test"


class DummyUser:
    id = "user-test"


def test_ai_rate_limit_blocks_user_after_hourly_limit(monkeypatch):
    reset_ai_rate_limiters()
    monkeypatch.setattr(settings, "ai_rate_limit_enabled", True)
    monkeypatch.setattr(settings, "ai_rate_limit_per_user_per_hour", 2)
    monkeypatch.setattr(settings, "ai_rate_limit_per_tenant_per_day", 100)

    check_ai_rate_limit(tenant=DummyTenant(), user=DummyUser(), now=10)
    check_ai_rate_limit(tenant=DummyTenant(), user=DummyUser(), now=11)
    with pytest.raises(AiRateLimitExceeded) as exc:
        check_ai_rate_limit(tenant=DummyTenant(), user=DummyUser(), now=12)
    assert exc.value.status_code == 429
    assert exc.value.headers["X-AI-RateLimit-Scope"] == "user_hour"
    reset_ai_rate_limiters()


def test_ai_rate_limit_blocks_tenant_after_daily_limit(monkeypatch):
    reset_ai_rate_limiters()
    monkeypatch.setattr(settings, "ai_rate_limit_enabled", True)
    monkeypatch.setattr(settings, "ai_rate_limit_per_user_per_hour", 100)
    monkeypatch.setattr(settings, "ai_rate_limit_per_tenant_per_day", 1)

    check_ai_rate_limit(tenant=DummyTenant(), user=DummyUser(), now=10)
    with pytest.raises(AiRateLimitExceeded) as exc:
        check_ai_rate_limit(tenant=DummyTenant(), user=type("OtherUser", (), {"id": "user-two"})(), now=11)
    assert exc.value.headers["X-AI-RateLimit-Scope"] == "tenant_day"
    reset_ai_rate_limiters()
