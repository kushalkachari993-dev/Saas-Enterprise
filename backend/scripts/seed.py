from datetime import date
from decimal import Decimal
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select

from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password
from app.models.commerce import DailyPrice, InventoryBatch, Product, StockMovement, Supplier
from app.models.tenant import Tenant, TenantUser
from app.models.user import Role, User


def get_or_create_role(db, key: str, name: str) -> Role:
    role = db.scalar(select(Role).where(Role.key == key))
    if role:
        return role
    role = Role(key=key, name=name)
    db.add(role)
    db.flush()
    return role


def main() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        owner_role = get_or_create_role(db, "business_owner", "Business Owner")
        get_or_create_role(db, "manager", "Manager")
        get_or_create_role(db, "staff", "Staff")
        get_or_create_role(db, "sales_executive", "Sales Executive")
        get_or_create_role(db, "warehouse_operator", "Warehouse Operator")

        user = db.scalar(select(User).where(User.email == "owner@keralarubber.example"))
        if not user:
            user = User(
                name="Anil Mathew",
                email="owner@keralarubber.example",
                phone="+91 98765 41020",
                password_hash=hash_password("password123"),
            )
            db.add(user)
            db.flush()

        tenant = db.scalar(select(Tenant).where(Tenant.slug == "kerala-rubber-mart"))
        if not tenant:
            tenant = Tenant(
                business_name="Kerala Rubber Mart",
                slug="kerala-rubber-mart",
                industry="natural_rubber",
                contact_phone="+91 98765 41020",
                whatsapp_phone="+91 98765 41020",
                location="Kottayam, Kerala",
            )
            db.add(tenant)
            db.flush()

        membership = db.scalar(select(TenantUser).where(TenantUser.tenant_id == tenant.id, TenantUser.user_id == user.id))
        if not membership:
            db.add(TenantUser(tenant_id=tenant.id, user_id=user.id, role_id=owner_role.id))

        if not db.scalar(select(Product).where(Product.tenant_id == tenant.id, Product.name == "RSS-4")):
            rss4 = Product(tenant_id=tenant.id, name="RSS-4", unit_type="kg", default_price=Decimal("185.00"))
            rss5 = Product(tenant_id=tenant.id, name="RSS-5", unit_type="kg", default_price=Decimal("178.00"))
            db.add_all([rss4, rss5])
            db.flush()
            db.add_all(
                [
                    DailyPrice(tenant_id=tenant.id, product_id=rss4.id, price_date=date(2026, 6, 11), price=Decimal("185.00"), previous_price=Decimal("182.00"), created_by=user.id),
                    DailyPrice(tenant_id=tenant.id, product_id=rss5.id, price_date=date(2026, 6, 11), price=Decimal("178.00"), previous_price=Decimal("179.00"), created_by=user.id),
                ]
            )

        supplier = db.scalar(select(Supplier).where(Supplier.tenant_id == tenant.id, Supplier.name == "Highrange Collections"))
        if not supplier:
            supplier = Supplier(tenant_id=tenant.id, name="Highrange Collections", phone="+91 94471 88001", location="Pala", reliability_score=Decimal("91.00"))
            db.add(supplier)
            db.flush()

        rss4 = db.scalar(select(Product).where(Product.tenant_id == tenant.id, Product.name == "RSS-4"))
        if rss4 and not db.scalar(select(InventoryBatch).where(InventoryBatch.tenant_id == tenant.id, InventoryBatch.product_id == rss4.id)):
            batch = InventoryBatch(
                tenant_id=tenant.id,
                product_id=rss4.id,
                supplier_id=supplier.id,
                warehouse_location="main",
                quantity=Decimal("5400.000"),
                quality_grade="A",
            )
            db.add(batch)
            db.flush()
            db.add(
                StockMovement(
                    tenant_id=tenant.id,
                    product_id=rss4.id,
                    inventory_batch_id=batch.id,
                    movement_type="stock_in",
                    quantity=batch.quantity,
                    reason="Seed purchase stock",
                    created_by=user.id,
                )
            )

        db.commit()
        print("Seed complete. Login with owner@keralarubber.example / password123")
    finally:
        db.close()


if __name__ == "__main__":
    main()
