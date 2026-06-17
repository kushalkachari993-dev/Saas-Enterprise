import time
import uuid

from fastapi import HTTPException, status

from app.core.config import settings
from app.core.rate_limit import FixedWindowRateLimiter, RedisFixedWindowRateLimiter
from app.models.tenant import Tenant
from app.models.user import User


class AiRateLimitExceeded(HTTPException):
    def __init__(self, *, scope: str, limit: int, remaining: int, reset_at: int, retry_after: int) -> None:
        super().__init__(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"AI generation limit reached for {scope}",
            headers={
                "Retry-After": str(retry_after),
                "X-AI-RateLimit-Scope": scope,
                "X-AI-RateLimit-Limit": str(limit),
                "X-AI-RateLimit-Remaining": str(remaining),
                "X-AI-RateLimit-Reset": str(reset_at),
            },
        )


user_hour_limiter = FixedWindowRateLimiter(window_seconds=3600)
tenant_day_limiter = FixedWindowRateLimiter(window_seconds=86400)


def active_ai_limiters() -> tuple[FixedWindowRateLimiter | RedisFixedWindowRateLimiter, FixedWindowRateLimiter | RedisFixedWindowRateLimiter]:
    if settings.ai_rate_limit_backend == "redis":
        from app.core.redis_client import redis_client

        redis = redis_client()
        if redis:
            return (
                RedisFixedWindowRateLimiter(redis, window_seconds=3600, prefix="tradeos:ai:user"),
                RedisFixedWindowRateLimiter(redis, window_seconds=86400, prefix="tradeos:ai:tenant"),
            )
    return user_hour_limiter, tenant_day_limiter


def check_ai_rate_limit(*, tenant: Tenant, user: User, now: float | None = None) -> None:
    if not settings.ai_rate_limit_enabled:
        return
    now = now or time.time()
    active_user_limiter, active_tenant_limiter = active_ai_limiters()
    user_decision = active_user_limiter.check(
        f"ai:user:{user.id}",
        settings.ai_rate_limit_per_user_per_hour,
        now=now,
    )
    if not user_decision.allowed:
        raise AiRateLimitExceeded(
            scope="user_hour",
            limit=user_decision.limit,
            remaining=user_decision.remaining,
            reset_at=user_decision.reset_at,
            retry_after=user_decision.retry_after,
        )

    tenant_decision = active_tenant_limiter.check(
        f"ai:tenant:{tenant.id}",
        settings.ai_rate_limit_per_tenant_per_day,
        now=now,
    )
    if not tenant_decision.allowed:
        raise AiRateLimitExceeded(
            scope="tenant_day",
            limit=tenant_decision.limit,
            remaining=tenant_decision.remaining,
            reset_at=tenant_decision.reset_at,
            retry_after=tenant_decision.retry_after,
        )


def reset_ai_rate_limiters() -> None:
    user_hour_limiter._buckets.clear()
    tenant_day_limiter._buckets.clear()
