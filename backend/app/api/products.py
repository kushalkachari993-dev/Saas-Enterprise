import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission
from app.core.database import get_db
from app.core.plans import enforce_plan_limit
from app.models.commerce import Product
from app.models.tenant import Tenant
from app.models.user import User
from app.schemas.product import ProductCreate, ProductResponse, ProductUpdate
from app.services.audit import write_audit


router = APIRouter()


@router.get("", response_model=list[ProductResponse])
def list_products(
    tenant: Tenant = Depends(require_permission("products:write")),
    db: Session = Depends(get_db),
) -> list[Product]:
    return list(db.scalars(select(Product).where(Product.tenant_id == tenant.id).order_by(Product.name)))


@router.post("", response_model=ProductResponse, status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductCreate,
    tenant: Tenant = Depends(require_permission("products:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Product:
    enforce_plan_limit(db, tenant, "products")
    product = Product(tenant_id=tenant.id, **payload.model_dump())
    db.add(product)
    db.flush()
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Created product {product.name}", entity_type="products", entity_id=product.id)
    db.commit()
    db.refresh(product)
    return product


@router.patch("/{product_id}", response_model=ProductResponse)
def update_product(
    product_id: uuid.UUID,
    payload: ProductUpdate,
    tenant: Tenant = Depends(require_permission("products:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Product:
    product = db.scalar(select(Product).where(Product.id == product_id, Product.tenant_id == tenant.id))
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(product, key, value)
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Updated product {product.name}", entity_type="products", entity_id=product.id)
    db.commit()
    db.refresh(product)
    return product


@router.delete("/{product_id}", response_model=ProductResponse)
def deactivate_product(
    product_id: uuid.UUID,
    tenant: Tenant = Depends(require_permission("products:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Product:
    product = db.scalar(select(Product).where(Product.id == product_id, Product.tenant_id == tenant.id))
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    product.status = "inactive"
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Deactivated product {product.name}", entity_type="products", entity_id=product.id)
    db.commit()
    db.refresh(product)
    return product
