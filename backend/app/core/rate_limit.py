import time
from dataclasses import dataclass
from typing import Callable

from fastapi import Request
from fastapi.responses import JSONResponse, Response

from app.core.config import settings
from app.core.security import decode_access_token


@dataclass
class RateLimitDecision:
    allowed: bool
    limit: int
    remaining: int
    reset_at: int
    retry_after: int = 0


class FixedWindowRateLimiter:
    def __init__(self, window_seconds: int = 60) -> None:
        self.window_seconds = window_seconds
        self._buckets: dict[tuple[str, int], int] = {}

    def check(self, key: str, limit: int, now: float | None = None) -> RateLimitDecision:
        now = now or time.time()
        window = int(now // self.window_seconds)
        bucket_key = (key, window)
        count = self._buckets.get(bucket_key, 0) + 1
        self._buckets[bucket_key] = count
        self._prune(window)
        reset_at = (window + 1) * self.window_seconds
        remaining = max(limit - count, 0)
        return RateLimitDecision(
            allowed=count <= limit,
            limit=limit,
            remaining=remaining,
            reset_at=reset_at,
            retry_after=max(reset_at - int(now), 1),
        )

    def _prune(self, current_window: int) -> None:
        stale = [key for key in self._buckets if key[1] < current_window - 1]
        for key in stale:
            self._buckets.pop(key, None)


class RedisFixedWindowRateLimiter:
    def __init__(self, redis, window_seconds: int = 60, prefix: str = "tradeos:rate") -> None:
        self.redis = redis
        self.window_seconds = window_seconds
        self.prefix = prefix

    def check(self, key: str, limit: int, now: float | None = None) -> RateLimitDecision:
        now = now or time.time()
        window = int(now // self.window_seconds)
        reset_at = (window + 1) * self.window_seconds
        redis_key = f"{self.prefix}:{window}:{key}"
        count = int(self.redis.incr(redis_key))
        if count == 1:
            self.redis.expire(redis_key, self.window_seconds * 2)
        remaining = max(limit - count, 0)
        return RateLimitDecision(
            allowed=count <= limit,
            limit=limit,
            remaining=remaining,
            reset_at=reset_at,
            retry_after=max(reset_at - int(now), 1),
        )


limiter = FixedWindowRateLimiter()


def active_limiter() -> FixedWindowRateLimiter | RedisFixedWindowRateLimiter:
    if settings.rate_limit_backend == "redis":
        from app.core.redis_client import redis_client

        redis = redis_client()
        if redis:
            return RedisFixedWindowRateLimiter(redis)
    return limiter


def client_ip(request: Request) -> str:
    if settings.rate_limit_trusted_proxy:
        forwarded_for = request.headers.get("x-forwarded-for")
        if forwarded_for:
            return forwarded_for.split(",", 1)[0].strip()
    return request.client.host if request.client else "unknown"


def requester_identity(request: Request) -> str:
    authorization = request.headers.get("authorization", "")
    if authorization.lower().startswith("bearer "):
        try:
            payload = decode_access_token(authorization.split(" ", 1)[1])
            return f"user:{payload.get('sub')}"
        except Exception:
            pass
    return f"ip:{client_ip(request)}"


def request_limit(request: Request) -> tuple[str, int]:
    path = request.url.path
    identity = requester_identity(request)
    if path.startswith("/auth/"):
        return f"auth:{client_ip(request)}:{path}", settings.rate_limit_auth_per_minute
    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        return f"write:{identity}", settings.rate_limit_write_per_minute
    return f"general:{identity}", settings.rate_limit_general_per_minute


def add_rate_limit_headers(response: Response, decision: RateLimitDecision) -> None:
    response.headers["X-RateLimit-Limit"] = str(decision.limit)
    response.headers["X-RateLimit-Remaining"] = str(decision.remaining)
    response.headers["X-RateLimit-Reset"] = str(decision.reset_at)
    if not decision.allowed:
        response.headers["Retry-After"] = str(decision.retry_after)


async def rate_limit_middleware(request: Request, call_next: Callable) -> Response:
    if not settings.rate_limit_enabled or request.url.path in {"/health", "/ready", "/metrics", "/openapi.json"} or request.url.path.startswith("/docs"):
        return await call_next(request)

    key, limit = request_limit(request)
    decision = active_limiter().check(key, limit)
    if not decision.allowed:
        response = JSONResponse(status_code=429, content={"detail": "Rate limit exceeded"})
        add_rate_limit_headers(response, decision)
        return response

    response = await call_next(request)
    add_rate_limit_headers(response, decision)
    return response
