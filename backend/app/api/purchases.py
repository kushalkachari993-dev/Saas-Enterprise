from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission, require_tenant
from app.core.database import get_db
from app.models.commerce import InventoryBatch, Product, PurchaseOrder, PurchaseOrderItem, StockMovement, Supplier
from app.models.tenant import Tenant
from app.models.user import User
from app.schemas.purchase import PurchaseOrderCreate, PurchaseOrderItemResponse, PurchaseOrderResponse
from app.services.audit import write_audit


router = APIRouter()


@router.get("", response_model=list[PurchaseOrderResponse])
def list_purchase_orders(tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> list[PurchaseOrderResponse]:
    orders = list(db.scalars(select(PurchaseOrder).where(PurchaseOrder.tenant_id == tenant.id).order_by(PurchaseOrder.purchase_date.desc())))
    order_ids = [order.id for order in orders]
    items = list(db.scalars(select(PurchaseOrderItem).where(PurchaseOrderItem.tenant_id == tenant.id, PurchaseOrderItem.purchase_order_id.in_(order_ids)))) if order_ids else []
    items_by_order = {order.id: [] for order in orders}
    for item in items:
        items_by_order[item.purchase_order_id].append(PurchaseOrderItemResponse.model_validate(item))
    return [
        PurchaseOrderResponse(
            id=order.id,
            supplier_id=order.supplier_id,
            purchase_date=order.purchase_date,
            total_amount=order.total_amount,
            payment_status=order.payment_status,
            transport_status=order.transport_status,
            items=items_by_order[order.id],
        )
        for order in orders
    ]


@router.post("", response_model=PurchaseOrderResponse, status_code=status.HTTP_201_CREATED)
def create_purchase_order(
    payload: PurchaseOrderCreate,
    tenant: Tenant = Depends(require_permission("purchases:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PurchaseOrderResponse:
    supplier = db.scalar(select(Supplier).where(Supplier.id == payload.supplier_id, Supplier.tenant_id == tenant.id))
    if not supplier:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Supplier not found in this tenant")
    if not payload.items:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Purchase order requires at least one item")

    products = {
        product.id: product
        for product in db.scalars(select(Product).where(Product.tenant_id == tenant.id, Product.id.in_([item.product_id for item in payload.items])))
    }
    missing_products = [str(item.product_id) for item in payload.items if item.product_id not in products]
    if missing_products:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Products not found in this tenant: {', '.join(missing_products)}")

    total_amount = sum((item.quantity * item.price_per_unit for item in payload.items), Decimal("0"))
    purchase_order = PurchaseOrder(
        tenant_id=tenant.id,
        supplier_id=payload.supplier_id,
        purchase_date=payload.purchase_date,
        total_amount=total_amount,
        payment_status=payload.payment_status,
        transport_status=payload.transport_status,
    )
    db.add(purchase_order)
    db.flush()

    response_items: list[PurchaseOrderItemResponse] = []
    for item in payload.items:
        purchase_item = PurchaseOrderItem(
            tenant_id=tenant.id,
            purchase_order_id=purchase_order.id,
            product_id=item.product_id,
            quantity=item.quantity,
            price_per_unit=item.price_per_unit,
            quality_grade=item.quality_grade,
        )
        db.add(purchase_item)
        db.flush()
        batch = InventoryBatch(
            tenant_id=tenant.id,
            product_id=item.product_id,
            supplier_id=payload.supplier_id,
            warehouse_location=item.warehouse_location,
            quantity=item.quantity,
            quality_grade=item.quality_grade,
        )
        db.add(batch)
        db.flush()
        db.add(
            StockMovement(
                tenant_id=tenant.id,
                product_id=item.product_id,
                inventory_batch_id=batch.id,
                movement_type="stock_in",
                quantity=item.quantity,
                reason=f"Purchase order {purchase_order.id}",
                created_by=current_user.id,
            )
        )
        response_items.append(PurchaseOrderItemResponse.model_validate(purchase_item))

    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Created purchase order {purchase_order.id}", entity_type="purchase_orders", entity_id=purchase_order.id)
    db.commit()
    db.refresh(purchase_order)
    return PurchaseOrderResponse(
        id=purchase_order.id,
        supplier_id=purchase_order.supplier_id,
        purchase_date=purchase_order.purchase_date,
        total_amount=purchase_order.total_amount,
        payment_status=purchase_order.payment_status,
        transport_status=purchase_order.transport_status,
        items=response_items,
    )
