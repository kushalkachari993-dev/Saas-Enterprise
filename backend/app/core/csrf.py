import secrets
from collections.abc import Callable

from fastapi import Request, Response, status
from fastapi.responses import JSONResponse

from app.core.config import settings


UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
CSRF_EXEMPT_PATHS = {
    "/auth/csrf",
    "/auth/dev-seed",
    "/auth/login",
    "/auth/password-reset/confirm",
    "/auth/password-reset/request",
    "/auth/register",
}


def new_csrf_token() -> str:
    return secrets.token_urlsafe(32)


def set_csrf_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=settings.csrf_cookie_name,
        value=token,
        max_age=settings.access_token_expire_minutes * 60,
        httponly=False,
        secure=settings.csrf_cookie_secure,
        samesite=settings.auth_cookie_samesite,
        path="/",
    )


def clear_csrf_cookie(response: Response) -> None:
    response.delete_cookie(key=settings.csrf_cookie_name, path="/")


def csrf_is_required(request: Request) -> bool:
    if not settings.csrf_enabled:
        return False
    if request.method not in UNSAFE_METHODS:
        return False
    if request.url.path in CSRF_EXEMPT_PATHS:
        return False
    if request.url.path in {"/health", "/ready", "/metrics", "/openapi.json"} or request.url.path.startswith("/docs"):
        return False
    authorization = request.headers.get("authorization", "")
    if authorization.lower().startswith("bearer "):
        return False
    return bool(request.cookies.get(settings.auth_cookie_name))


async def csrf_middleware(request: Request, call_next: Callable) -> Response:
    if csrf_is_required(request):
        cookie_token = request.cookies.get(settings.csrf_cookie_name)
        header_token = request.headers.get(settings.csrf_header_name)
        if not cookie_token or not header_token or not secrets.compare_digest(cookie_token, header_token):
            return JSONResponse(
                status_code=status.HTTP_403_FORBIDDEN,
                content={"detail": "CSRF token is missing or invalid"},
            )
    return await call_next(request)
