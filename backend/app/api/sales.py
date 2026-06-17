import uuid
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission, require_tenant
from app.core.database import get_db
from app.models.commerce import Customer, Product, SalesOrder, SalesOrderItem
from app.models.tenant import Tenant
from app.models.user import User
from app.schemas.sales import SalesOrderCreate, SalesOrderItemResponse, SalesOrderResponse, SalesOrderUpdate, SalesPaymentUpdate
from app.services.audit import write_audit
from app.services.inventory import dispatch_reserved_stock, release_reserved_stock, reserve_stock


router = APIRouter()


def response_for_order(db: Session, tenant_id: uuid.UUID, order: SalesOrder) -> SalesOrderResponse:
    items = list(db.scalars(select(SalesOrderItem).where(SalesOrderItem.tenant_id == tenant_id, SalesOrderItem.sales_order_id == order.id)))
    return SalesOrderResponse(
        id=order.id,
        customer_id=order.customer_id,
        order_date=order.order_date,
        total_amount=order.total_amount,
        payment_status=order.payment_status,
        dispatch_status=order.dispatch_status,
        delivery_status=order.delivery_status,
        items=[SalesOrderItemResponse.model_validate(item) for item in items],
    )


@router.get("", response_model=list[SalesOrderResponse])
def list_sales_orders(tenant: Tenant = Depends(require_tenant), db: Session = Depends(get_db)) -> list[SalesOrderResponse]:
    orders = list(db.scalars(select(SalesOrder).where(SalesOrder.tenant_id == tenant.id).order_by(SalesOrder.order_date.desc(), SalesOrder.created_at.desc())))
    return [response_for_order(db, tenant.id, order) for order in orders]


@router.post("", response_model=SalesOrderResponse, status_code=status.HTTP_201_CREATED)
def create_sales_order(
    payload: SalesOrderCreate,
    tenant: Tenant = Depends(require_permission("sales:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SalesOrderResponse:
    customer = db.scalar(select(Customer).where(Customer.id == payload.customer_id, Customer.tenant_id == tenant.id))
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found in this tenant")
    if not payload.items:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Sales order requires at least one item")

    products = {
        product.id: product
        for product in db.scalars(select(Product).where(Product.tenant_id == tenant.id, Product.id.in_([item.product_id for item in payload.items])))
    }
    missing_products = [str(item.product_id) for item in payload.items if item.product_id not in products]
    if missing_products:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Products not found in this tenant: {', '.join(missing_products)}")

    total_amount = sum((item.quantity * item.price_per_unit for item in payload.items), Decimal("0"))
    order = SalesOrder(
        tenant_id=tenant.id,
        customer_id=payload.customer_id,
        order_date=payload.order_date,
        total_amount=total_amount,
        payment_status=payload.payment_status,
        dispatch_status="reserved",
        delivery_status="pending",
    )
    db.add(order)
    db.flush()

    for item in payload.items:
        reserve_stock(
            db,
            tenant_id=tenant.id,
            product_id=item.product_id,
            quantity=item.quantity,
            actor_user_id=current_user.id,
            reason=f"Sales order {order.id}",
        )
        db.add(
            SalesOrderItem(
                tenant_id=tenant.id,
                sales_order_id=order.id,
                product_id=item.product_id,
                quantity=item.quantity,
                price_per_unit=item.price_per_unit,
            )
        )

    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Created sales order {order.id}", entity_type="sales_orders", entity_id=order.id)
    db.commit()
    db.refresh(order)
    return response_for_order(db, tenant.id, order)


@router.post("/{order_id}/dispatch", response_model=SalesOrderResponse)
def dispatch_sales_order(
    order_id: uuid.UUID,
    tenant: Tenant = Depends(require_permission("sales:dispatch")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SalesOrderResponse:
    order = db.scalar(select(SalesOrder).where(SalesOrder.id == order_id, SalesOrder.tenant_id == tenant.id))
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sales order not found")
    if order.dispatch_status == "dispatched":
        return response_for_order(db, tenant.id, order)

    items = list(db.scalars(select(SalesOrderItem).where(SalesOrderItem.tenant_id == tenant.id, SalesOrderItem.sales_order_id == order.id)))
    for item in items:
        dispatch_reserved_stock(
            db,
            tenant_id=tenant.id,
            product_id=item.product_id,
            quantity=item.quantity,
            actor_user_id=current_user.id,
            reason=f"Dispatch sales order {order.id}",
        )
    order.dispatch_status = "dispatched"
    order.delivery_status = "in_transit"
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Dispatched sales order {order.id}", entity_type="sales_orders", entity_id=order.id)
    db.commit()
    db.refresh(order)
    return response_for_order(db, tenant.id, order)


@router.patch("/{order_id}", response_model=SalesOrderResponse)
def update_sales_order(
    order_id: uuid.UUID,
    payload: SalesOrderUpdate,
    tenant: Tenant = Depends(require_permission("sales:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SalesOrderResponse:
    order = db.scalar(select(SalesOrder).where(SalesOrder.id == order_id, SalesOrder.tenant_id == tenant.id))
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sales order not found")

    if payload.order_date is not None:
        order.order_date = payload.order_date
    if payload.payment_status is not None:
        order.payment_status = payload.payment_status

    if payload.items:
        if order.dispatch_status == "dispatched":
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cannot edit quantities after dispatch")
        existing_items = {
            item.id: item
            for item in db.scalars(select(SalesOrderItem).where(SalesOrderItem.tenant_id == tenant.id, SalesOrderItem.sales_order_id == order.id))
        }
        for item_update in payload.items:
            item = existing_items.get(item_update.id)
            if not item:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sales order item not found")
            if item_update.quantity is not None and item_update.quantity != item.quantity:
                delta = item_update.quantity - item.quantity
                if delta > 0:
                    reserve_stock(
                        db,
                        tenant_id=tenant.id,
                        product_id=item.product_id,
                        quantity=delta,
                        actor_user_id=current_user.id,
                        reason=f"Edit sales order {order.id}",
                    )
                else:
                    release_reserved_stock(
                        db,
                        tenant_id=tenant.id,
                        product_id=item.product_id,
                        quantity=abs(delta),
                        actor_user_id=current_user.id,
                        reason=f"Edit sales order {order.id}",
                    )
                item.quantity = item_update.quantity
            if item_update.price_per_unit is not None:
                item.price_per_unit = item_update.price_per_unit

    items = list(db.scalars(select(SalesOrderItem).where(SalesOrderItem.tenant_id == tenant.id, SalesOrderItem.sales_order_id == order.id)))
    order.total_amount = sum((item.quantity * item.price_per_unit for item in items), Decimal("0"))
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Updated sales order {order.id}", entity_type="sales_orders", entity_id=order.id)
    db.commit()
    db.refresh(order)
    return response_for_order(db, tenant.id, order)


@router.patch("/{order_id}/payment", response_model=SalesOrderResponse)
def update_sales_payment(
    order_id: uuid.UUID,
    payload: SalesPaymentUpdate,
    tenant: Tenant = Depends(require_permission("payments:write")),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SalesOrderResponse:
    order = db.scalar(select(SalesOrder).where(SalesOrder.id == order_id, SalesOrder.tenant_id == tenant.id))
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sales order not found")
    order.payment_status = payload.payment_status
    write_audit(db, tenant_id=tenant.id, actor_user_id=current_user.id, action=f"Updated sales order payment to {payload.payment_status}", entity_type="sales_orders", entity_id=order.id)
    db.commit()
    db.refresh(order)
    return response_for_order(db, tenant.id, order)
