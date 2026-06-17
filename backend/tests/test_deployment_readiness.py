import pytest

from app.core.config import Settings
from app.core.rate_limit import FixedWindowRateLimiter, RedisFixedWindowRateLimiter


def test_ready_endpoint_checks_database(client):
    response = client.get("/ready")
    assert response.status_code == 200, response.text
    assert response.json() == {"status": "ready", "database": "ok"}


def test_rate_limit_headers_are_returned(client):
    response = client.get("/health")
    assert response.status_code == 200, response.text
    # Health is intentionally excluded so readiness probes do not burn quota.
    assert "X-RateLimit-Limit" not in response.headers

    seeded = client.post("/auth/dev-seed")
    assert seeded.status_code == 200, seeded.text
    assert seeded.headers["X-RateLimit-Limit"]
    assert seeded.headers["X-RateLimit-Remaining"]
    assert seeded.headers["X-RateLimit-Reset"]


def test_production_rejects_default_jwt_secret():
    settings = Settings(
        environment="production",
        database_url="postgresql+psycopg://user:password@example.com:5432/app",
        jwt_secret="change-this-in-production",
    )
    with pytest.raises(ValueError, match="JWT_SECRET must be changed"):
        settings.validate_production()


def test_production_requires_strong_jwt_secret():
    settings = Settings(
        environment="production",
        database_url="postgresql+psycopg://user:password@example.com:5432/app",
        jwt_secret="short",
    )
    with pytest.raises(ValueError, match="at least 32 characters"):
        settings.validate_production()


def test_production_openai_provider_requires_api_key():
    settings = Settings(
        environment="production",
        database_url="postgresql+psycopg://user:password@example.com:5432/app",
        jwt_secret="x" * 32,
        auth_cookie_secure=True,
        csrf_cookie_secure=True,
        redis_url="redis://localhost:6379/0",
        rate_limit_backend="redis",
        ai_rate_limit_backend="redis",
        job_queue_backend="redis",
        ai_provider="openai",
        openai_api_key=None,
    )
    with pytest.raises(ValueError, match="OPENAI_API_KEY is required"):
        settings.validate_production()


def test_cors_origins_parse_from_comma_separated_env():
    settings = Settings(
        database_url="postgresql+psycopg://user:password@example.com:5432/app",
        jwt_secret="development-secret",
        cors_origins="https://app.example.com, https://admin.example.com",
    )
    assert settings.cors_origin_list == ["https://app.example.com", "https://admin.example.com"]


def test_production_rejects_disabled_rate_limiting():
    settings = Settings(
        environment="production",
        database_url="postgresql+psycopg://user:password@example.com:5432/app",
        jwt_secret="x" * 32,
        auth_cookie_secure=True,
        csrf_cookie_secure=True,
        redis_url="redis://localhost:6379/0",
        rate_limit_backend="redis",
        ai_rate_limit_backend="redis",
        job_queue_backend="redis",
        rate_limit_enabled=False,
    )
    with pytest.raises(ValueError, match="RATE_LIMIT_ENABLED"):
        settings.validate_production()


def test_production_rejects_disabled_ai_rate_limiting():
    settings = Settings(
        environment="production",
        database_url="postgresql+psycopg://user:password@example.com:5432/app",
        jwt_secret="x" * 32,
        auth_cookie_secure=True,
        csrf_cookie_secure=True,
        redis_url="redis://localhost:6379/0",
        rate_limit_backend="redis",
        ai_rate_limit_backend="redis",
        job_queue_backend="redis",
        ai_rate_limit_enabled=False,
    )
    with pytest.raises(ValueError, match="AI_RATE_LIMIT_ENABLED"):
        settings.validate_production()


def test_production_requires_secure_auth_cookie():
    settings = Settings(
        environment="production",
        database_url="postgresql+psycopg://user:password@example.com:5432/app",
        jwt_secret="x" * 32,
        auth_cookie_secure=False,
    )
    with pytest.raises(ValueError, match="AUTH_COOKIE_SECURE"):
        settings.validate_production()


def test_production_requires_secure_csrf_cookie():
    settings = Settings(
        environment="production",
        database_url="postgresql+psycopg://user:password@example.com:5432/app",
        jwt_secret="x" * 32,
        auth_cookie_secure=True,
        csrf_cookie_secure=False,
    )
    with pytest.raises(ValueError, match="CSRF_COOKIE_SECURE"):
        settings.validate_production()


def test_production_requires_redis_backends():
    settings = Settings(
        environment="production",
        database_url="postgresql+psycopg://user:password@example.com:5432/app",
        jwt_secret="x" * 32,
        auth_cookie_secure=True,
        csrf_cookie_secure=True,
        redis_url="redis://localhost:6379/0",
        rate_limit_backend="memory",
        ai_rate_limit_backend="redis",
        job_queue_backend="redis",
    )
    with pytest.raises(ValueError, match="RATE_LIMIT_BACKEND"):
        settings.validate_production()


def test_redis_url_required_when_redis_backend_is_enabled():
    settings = Settings(
        database_url="postgresql+psycopg://user:password@example.com:5432/app",
        jwt_secret="development-secret",
        rate_limit_backend="redis",
        redis_url=None,
    )
    with pytest.raises(ValueError, match="REDIS_URL"):
        settings.validate_production()


def test_security_headers_are_returned(client):
    response = client.get("/health")
    assert response.status_code == 200, response.text
    assert response.headers["X-Request-ID"]
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["Referrer-Policy"]
    assert response.headers["Permissions-Policy"]
    assert "frame-ancestors 'none'" in response.headers["Content-Security-Policy"]


def test_request_id_is_accepted_and_returned(client):
    response = client.get("/health", headers={"X-Request-ID": "test-request-id-123"})
    assert response.status_code == 200, response.text
    assert response.headers["X-Request-ID"] == "test-request-id-123"


def test_metrics_endpoint_exposes_http_counters(client):
    client.get("/health")
    response = client.get("/metrics")
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("text/plain")
    body = response.text
    assert "tradeos_app_info" in body
    assert "tradeos_http_requests_total" in body
    assert 'method="GET"' in body
    assert 'path="/health"' in body


def test_fixed_window_rate_limiter_blocks_after_limit():
    limiter = FixedWindowRateLimiter(window_seconds=60)
    first = limiter.check("ip:test", limit=2, now=10)
    second = limiter.check("ip:test", limit=2, now=11)
    third = limiter.check("ip:test", limit=2, now=12)
    next_window = limiter.check("ip:test", limit=2, now=61)

    assert first.allowed is True
    assert first.remaining == 1
    assert second.allowed is True
    assert second.remaining == 0
    assert third.allowed is False
    assert third.retry_after > 0
    assert next_window.allowed is True


class FakeRedis:
    def __init__(self):
        self.values = {}
        self.expirations = {}

    def incr(self, key):
        self.values[key] = self.values.get(key, 0) + 1
        return self.values[key]

    def expire(self, key, ttl):
        self.expirations[key] = ttl


def test_redis_fixed_window_rate_limiter_blocks_after_limit():
    redis = FakeRedis()
    limiter = RedisFixedWindowRateLimiter(redis, window_seconds=60, prefix="test")

    first = limiter.check("ip:test", limit=2, now=10)
    second = limiter.check("ip:test", limit=2, now=11)
    third = limiter.check("ip:test", limit=2, now=12)

    assert first.allowed is True
    assert second.allowed is True
    assert third.allowed is False
    assert third.remaining == 0
    assert redis.expirations["test:0:ip:test"] == 120
