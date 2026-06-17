from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission, require_tenant
from app.core.database import get_db
from app.models.commerce import DailyPrice, Product
from app.models.tenant import Tenant
from app.models.user import User
from app.schemas.daily_price import DailyPriceCreate, DailyPriceResponse
from app.services.audit import write_audit


router = APIRouter()


@router.get("", response_model=list[DailyPriceResponse])
def list_daily_prices(
    tenant: Tenant = Depends(require_permission("prices:write")),
    db: Session = Depends(get_db),
) -> list[DailyPrice]:
    return list(
        db.scalars(
            select(DailyPrice)
            .where(DailyPrice.tenant_id == tenant.id)
            .order_by(DailyPrice.price_date.desc(), DailyPrice.created_at.desc())
        )
    )


@router.post("", response_model=DailyPriceResponse, status_code=status.HTTP_201_CREATED)
def create_daily_price(
    payload: DailyPriceCreate,
    tenant: Tenant = Depends(require_tenant),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailyPrice:
    product = db.scalar(select(Product).where(Product.id == payload.product_id, Product.tenant_id == tenant.id))
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found in this tenant")

    previous_price = db.scalar(
        select(DailyPrice.price)
        .where(DailyPrice.tenant_id == tenant.id, DailyPrice.product_id == product.id)
        .order_by(DailyPrice.price_date.desc(), DailyPrice.created_at.desc())
        .limit(1)
    )
    daily_price = DailyPrice(
        tenant_id=tenant.id,
        product_id=product.id,
        price_date=payload.price_date,
        price=payload.price,
        previous_price=previous_price,
        source=payload.source,
        created_by=current_user.id,
    )
    db.add(daily_price)
    db.flush()
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Updated {product.name} daily price", entity_type="daily_prices", entity_id=daily_price.id)
    db.commit()
    db.refresh(daily_price)
    return daily_price
