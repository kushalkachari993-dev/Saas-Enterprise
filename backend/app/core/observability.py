import json
import logging
import time
import uuid
from collections import defaultdict
from collections.abc import Callable
from contextvars import ContextVar

from fastapi import Request, Response
from fastapi.responses import JSONResponse, PlainTextResponse

from app.core.config import settings


request_id_context: ContextVar[str | None] = ContextVar("request_id", default=None)
logger = logging.getLogger("tradeos.api")

_request_counts: dict[tuple[str, str, str], int] = defaultdict(int)
_request_duration_sums: dict[tuple[str, str, str], float] = defaultdict(float)
_request_duration_max: dict[tuple[str, str, str], float] = defaultdict(float)


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "timestamp": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"),
        }
        for key, value in getattr(record, "fields", {}).items():
            payload[key] = value
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, default=str, separators=(",", ":"))


def configure_logging() -> None:
    root = logging.getLogger()
    if not root.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(JsonFormatter())
        root.addHandler(handler)
    for handler in root.handlers:
        if not isinstance(handler.formatter, JsonFormatter):
            handler.setFormatter(JsonFormatter())
    root.setLevel(logging.INFO)


def current_request_id() -> str | None:
    return request_id_context.get()


def request_id_from_header(request: Request) -> str:
    incoming = request.headers.get("x-request-id", "").strip()
    if incoming and len(incoming) <= 128:
        return incoming
    return uuid.uuid4().hex


def route_label(request: Request) -> str:
    route = request.scope.get("route")
    path = getattr(route, "path", None)
    return path or request.url.path


def record_request(method: str, path: str, status_code: int, duration_seconds: float) -> None:
    key = (method, path, str(status_code))
    _request_counts[key] += 1
    _request_duration_sums[key] += duration_seconds
    _request_duration_max[key] = max(_request_duration_max[key], duration_seconds)


def metrics_response() -> PlainTextResponse:
    lines = [
        "# HELP tradeos_app_info Application info.",
        "# TYPE tradeos_app_info gauge",
        f'tradeos_app_info{{service="{settings.app_name}",environment="{settings.environment}"}} 1',
        "# HELP tradeos_http_requests_total Total HTTP requests.",
        "# TYPE tradeos_http_requests_total counter",
    ]
    for (method, path, status_code), count in sorted(_request_counts.items()):
        lines.append(f'tradeos_http_requests_total{{method="{method}",path="{path}",status="{status_code}"}} {count}')
    lines.extend(
        [
            "# HELP tradeos_http_request_duration_seconds_sum Total HTTP request duration in seconds.",
            "# TYPE tradeos_http_request_duration_seconds_sum counter",
        ]
    )
    for (method, path, status_code), total in sorted(_request_duration_sums.items()):
        lines.append(f'tradeos_http_request_duration_seconds_sum{{method="{method}",path="{path}",status="{status_code}"}} {total:.6f}')
    lines.extend(
        [
            "# HELP tradeos_http_request_duration_seconds_count HTTP request duration count.",
            "# TYPE tradeos_http_request_duration_seconds_count counter",
        ]
    )
    for key, count in sorted(_request_counts.items()):
        method, path, status_code = key
        lines.append(f'tradeos_http_request_duration_seconds_count{{method="{method}",path="{path}",status="{status_code}"}} {count}')
    lines.extend(
        [
            "# HELP tradeos_http_request_duration_seconds_max Maximum observed HTTP request duration in seconds.",
            "# TYPE tradeos_http_request_duration_seconds_max gauge",
        ]
    )
    for (method, path, status_code), value in sorted(_request_duration_max.items()):
        lines.append(f'tradeos_http_request_duration_seconds_max{{method="{method}",path="{path}",status="{status_code}"}} {value:.6f}')
    return PlainTextResponse("\n".join(lines) + "\n", media_type="text/plain; version=0.0.4")


async def observability_middleware(request: Request, call_next: Callable) -> Response:
    request_id = request_id_from_header(request)
    token = request_id_context.set(request_id)
    start = time.perf_counter()
    status_code = 500
    path = request.url.path
    try:
        response = await call_next(request)
        status_code = response.status_code
    except Exception:
        duration = time.perf_counter() - start
        logger.exception(
            "request_failed",
            extra={
                "fields": {
                    "event": "request_failed",
                    "request_id": request_id,
                    "method": request.method,
                    "path": path,
                    "status_code": status_code,
                    "duration_ms": round(duration * 1000, 2),
                }
            },
        )
        record_request(request.method, path, status_code, duration)
        response = JSONResponse(status_code=500, content={"detail": "Internal server error", "request_id": request_id})
    else:
        duration = time.perf_counter() - start
        path = route_label(request)
        record_request(request.method, path, status_code, duration)
        logger.info(
            "request_completed",
            extra={
                "fields": {
                    "event": "request_completed",
                    "request_id": request_id,
                    "method": request.method,
                    "path": path,
                    "status_code": status_code,
                    "duration_ms": round(duration * 1000, 2),
                    "client_ip": request.client.host if request.client else "unknown",
                    "user_agent": request.headers.get("user-agent", ""),
                }
            },
        )
    finally:
        request_id_context.reset(token)
    response.headers["X-Request-ID"] = request_id
    return response
