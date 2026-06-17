from functools import lru_cache

from app.core.config import settings


@lru_cache(maxsize=1)
def redis_client():
    if not settings.redis_url:
        return None
    try:
        from redis import Redis
    except ImportError:
        return None
    return Redis.from_url(settings.redis_url, decode_responses=True, socket_timeout=2, socket_connect_timeout=2)


def reset_redis_client_cache() -> None:
    redis_client.cache_clear()
