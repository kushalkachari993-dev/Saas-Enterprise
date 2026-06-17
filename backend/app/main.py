from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api import audit, auth, backups, customer_groups, customers, daily_prices, inventory, notifications, payments, products, purchases, sales, suppliers, team, tenants
from app.core.database import SessionLocal
from app.core.config import settings
from app.core.csrf import csrf_middleware
from app.core.observability import configure_logging, metrics_response, observability_middleware
from app.core.rate_limit import rate_limit_middleware
from app.core.security_headers import security_headers_middleware


app = FastAPI(title=settings.app_name)

configure_logging()
app.middleware("http")(observability_middleware)
app.middleware("http")(security_headers_middleware)
app.middleware("http")(csrf_middleware)
app.middleware("http")(rate_limit_middleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/auth", tags=["auth"])
app.include_router(tenants.router, prefix="/tenants", tags=["tenants"])
app.include_router(customers.router, prefix="/customers", tags=["customers"])
app.include_router(customer_groups.router, prefix="/customer-groups", tags=["customer-groups"])
app.include_router(products.router, prefix="/products", tags=["products"])
app.include_router(daily_prices.router, prefix="/daily-prices", tags=["daily-prices"])
app.include_router(suppliers.router, prefix="/suppliers", tags=["suppliers"])
app.include_router(inventory.router, prefix="/inventory", tags=["inventory"])
app.include_router(purchases.router, prefix="/purchase-orders", tags=["purchase-orders"])
app.include_router(sales.router, prefix="/sales-orders", tags=["sales-orders"])
app.include_router(payments.router, prefix="/payments", tags=["payments"])
app.include_router(notifications.router, prefix="/notifications", tags=["notifications"])
app.include_router(team.router, prefix="/team", tags=["team"])
app.include_router(audit.router, prefix="/audit-logs", tags=["audit-logs"])
app.include_router(backups.router, prefix="/backups", tags=["backups"])


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": settings.app_name}


@app.get("/ready")
def ready() -> dict[str, str]:
    with SessionLocal() as db:
        db.execute(text("select 1"))
    return {"status": "ready", "database": "ok"}


@app.get("/metrics", include_in_schema=False)
def metrics() -> Response:
    return metrics_response()
