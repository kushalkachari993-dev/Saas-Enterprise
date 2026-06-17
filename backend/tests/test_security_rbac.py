import json
import uuid

import httpx
from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.plans import PLANS
from app.models.commerce import Customer
from app.models.tenant import Tenant


def create_customer(client: httpx.Client, headers: dict[str, str], label: str, customer_group: str = "general") -> dict:
    response = client.post(
        "/customers",
        headers=headers,
        json={
            "name": f"Customer {label}",
            "phone": None,
            "email": f"customer-{label}@example.com",
            "location": "Test City",
            "customer_group": customer_group,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def create_product(client: httpx.Client, headers: dict[str, str], label: str) -> dict:
    response = client.post(
        "/products",
        headers=headers,
        json={
            "name": f"Product {label}",
            "grade": "A",
            "unit_type": "kg",
            "default_price": "100.00",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_owner_can_create_employee_and_employee_permissions_are_enforced(client, register_tenant, unique_suffix, auth_headers):
    owner = register_tenant(f"rbac-{unique_suffix}")

    roles_response = client.get("/team/roles", headers=owner["headers"])
    assert roles_response.status_code == 200, roles_response.text
    assert {role["key"] for role in roles_response.json()} >= {"sales_executive", "warehouse_operator", "staff", "manager"}

    employee_email = f"sales-{unique_suffix}@example.com"
    member_response = client.post(
        "/team/members",
        headers=owner["headers"],
        json={
            "name": "Sales Employee",
            "email": employee_email,
            "phone": None,
            "password": "password123",
            "role_key": "sales_executive",
        },
    )
    assert member_response.status_code == 201, member_response.text
    member = member_response.json()
    assert member["role_key"] == "sales_executive"

    login_response = client.post("/auth/login", json={"email": employee_email, "password": "password123"})
    assert login_response.status_code == 200, login_response.text
    employee_headers = auth_headers(login_response.json()["access_token"])

    context_response = client.get("/tenants/current", headers=employee_headers)
    assert context_response.status_code == 200, context_response.text
    context = context_response.json()
    assert context["role"] == "Sales Executive"
    assert set(context["permissions"]) == {"customers:write", "notifications:write", "sales:write"}

    customer_response = client.post(
        "/customers",
        headers=employee_headers,
        json={"name": "Sales Customer", "phone": None, "email": f"sales-customer-{unique_suffix}@example.com"},
    )
    assert customer_response.status_code == 201, customer_response.text

    payment_response = client.post(
        "/payments",
        headers=employee_headers,
        json={
            "party_type": "customer",
            "party_id": customer_response.json()["id"],
            "amount_due": "10.00",
            "amount_paid": "0",
        },
    )
    assert payment_response.status_code == 403
    assert payment_response.json()["detail"] == "Permission required: payments:write"


def test_role_change_and_disable_membership_affect_access(client, register_tenant, unique_suffix, auth_headers):
    owner = register_tenant(f"member-{unique_suffix}")
    product = create_product(client, owner["headers"], f"member-{unique_suffix}")

    employee_email = f"warehouse-{unique_suffix}@example.com"
    member_response = client.post(
        "/team/members",
        headers=owner["headers"],
        json={
            "name": "Warehouse Employee",
            "email": employee_email,
            "phone": None,
            "password": "password123",
            "role_key": "sales_executive",
        },
    )
    assert member_response.status_code == 201, member_response.text
    member_id = member_response.json()["id"]

    login_response = client.post("/auth/login", json={"email": employee_email, "password": "password123"})
    assert login_response.status_code == 200, login_response.text
    employee_headers = auth_headers(login_response.json()["access_token"])

    blocked_inventory_response = client.post(
        "/inventory/batches",
        headers=employee_headers,
        json={"product_id": product["id"], "quantity": "1.000"},
    )
    assert blocked_inventory_response.status_code == 403

    role_response = client.patch(
        f"/team/members/{member_id}/role",
        headers=owner["headers"],
        json={"role_key": "warehouse_operator"},
    )
    assert role_response.status_code == 200, role_response.text
    assert role_response.json()["role_key"] == "warehouse_operator"

    allowed_inventory_response = client.post(
        "/inventory/batches",
        headers=employee_headers,
        json={"product_id": product["id"], "quantity": "1.000"},
    )
    assert allowed_inventory_response.status_code == 201, allowed_inventory_response.text

    disable_response = client.patch(f"/team/members/{member_id}/disable", headers=owner["headers"])
    assert disable_response.status_code == 200, disable_response.text
    assert disable_response.json()["invitation_status"] == "disabled"

    disabled_context_response = client.get("/tenants/current", headers=employee_headers)
    assert disabled_context_response.status_code == 403


def test_tenant_members_cannot_read_or_mutate_another_tenant(client, register_tenant, unique_suffix):
    tenant_a = register_tenant(f"tenant-a-{unique_suffix}")
    tenant_b = register_tenant(f"tenant-b-{unique_suffix}")

    customer_a = create_customer(client, tenant_a["headers"], f"tenant-a-{unique_suffix}")
    product_a = create_product(client, tenant_a["headers"], f"tenant-a-{unique_suffix}")

    customers_b_response = client.get("/customers", headers=tenant_b["headers"])
    assert customers_b_response.status_code == 200, customers_b_response.text
    assert customer_a["id"] not in {customer["id"] for customer in customers_b_response.json()}

    spoofed_headers = {**tenant_b["headers"], "X-Tenant-Id": tenant_a["tenant"]["id"]}
    spoofed_customer_response = client.get("/customers", headers=spoofed_headers)
    assert spoofed_customer_response.status_code == 403

    cross_tenant_price_response = client.post(
        "/daily-prices",
        headers=tenant_b["headers"],
        json={"product_id": product_a["id"], "price_date": "2026-06-13", "price": "123.00"},
    )
    assert cross_tenant_price_response.status_code == 404
    assert cross_tenant_price_response.json()["detail"] == "Product not found in this tenant"


def test_audit_logs_are_filterable_and_permission_protected(client, register_tenant, unique_suffix, auth_headers):
    owner = register_tenant(f"audit-{unique_suffix}")
    customer = create_customer(client, owner["headers"], f"audit-{unique_suffix}")

    audit_response = client.get("/audit-logs", headers=owner["headers"], params={"entity_type": "customers", "action": "Created"})
    assert audit_response.status_code == 200, audit_response.text
    logs = audit_response.json()
    assert any(log["entity_id"] == customer["id"] and "Created customer" in log["action"] for log in logs)
    assert all(log["entity_type"] == "customers" for log in logs)
    assert logs[0]["actor_email"]

    summary_response = client.get("/audit-logs/summary", headers=owner["headers"])
    assert summary_response.status_code == 200, summary_response.text
    assert summary_response.json()["by_entity_type"]["customers"] >= 1

    employee_email = f"audit-sales-{unique_suffix}@example.com"
    member_response = client.post(
        "/team/members",
        headers=owner["headers"],
        json={
            "name": "Audit Sales",
            "email": employee_email,
            "phone": None,
            "password": "password123",
            "role_key": "sales_executive",
        },
    )
    assert member_response.status_code == 201, member_response.text
    login_response = client.post("/auth/login", json={"email": employee_email, "password": "password123"})
    assert login_response.status_code == 200, login_response.text
    employee_headers = auth_headers(login_response.json()["access_token"])

    forbidden_response = client.get("/audit-logs", headers=employee_headers)
    assert forbidden_response.status_code == 403
    assert forbidden_response.json()["detail"] == "Permission required: audit:read"


def test_tenant_backup_export_contains_scoped_data_and_is_permission_protected(client, register_tenant, unique_suffix, auth_headers):
    owner = register_tenant(f"backup-{unique_suffix}")
    customer = create_customer(client, owner["headers"], f"backup-{unique_suffix}", customer_group="backup-group")
    product = create_product(client, owner["headers"], f"backup-{unique_suffix}")

    backup_response = client.get("/backups/tenant", headers=owner["headers"])
    assert backup_response.status_code == 200, backup_response.text
    assert "attachment" in backup_response.headers["content-disposition"]
    payload = backup_response.json()
    assert payload["format"] == "tradeos.tenant_backup.v1"
    assert payload["tenant"]["id"] == owner["tenant"]["id"]
    assert payload["exported_by"]["email"] == f"owner-backup-{unique_suffix}@example.com"
    assert payload["counts"]["customers"] >= 1
    assert any(item["id"] == customer["id"] for item in payload["tables"]["customers"])
    assert any(item["id"] == product["id"] for item in payload["tables"]["products"])
    assert "users" not in payload["tables"]

    audit_response = client.get("/audit-logs", headers=owner["headers"], params={"entity_type": "tenant_backups"})
    assert audit_response.status_code == 200, audit_response.text
    assert any(log["action"] == "Exported tenant backup" for log in audit_response.json())

    employee_email = f"backup-sales-{unique_suffix}@example.com"
    member_response = client.post(
        "/team/members",
        headers=owner["headers"],
        json={
            "name": "Backup Sales",
            "email": employee_email,
            "phone": None,
            "password": "password123",
            "role_key": "sales_executive",
        },
    )
    assert member_response.status_code == 201, member_response.text
    login_response = client.post("/auth/login", json={"email": employee_email, "password": "password123"})
    assert login_response.status_code == 200, login_response.text
    forbidden_response = client.get("/backups/tenant", headers=auth_headers(login_response.json()["access_token"]))
    assert forbidden_response.status_code == 403
    assert forbidden_response.json()["detail"] == "Permission required: backup:export"


def test_tenant_backup_restore_preview_and_restore_as_new_tenant(client, register_tenant, unique_suffix):
    owner = register_tenant(f"restore-{unique_suffix}")
    customer = create_customer(client, owner["headers"], f"restore-{unique_suffix}", customer_group="restore-group")
    product = create_product(client, owner["headers"], f"restore-{unique_suffix}")

    backup_response = client.get("/backups/tenant", headers=owner["headers"])
    assert backup_response.status_code == 200, backup_response.text
    backup_payload = backup_response.json()
    backup_file = json.dumps(backup_payload)

    preview_response = client.post(
        "/backups/tenant/restore/preview",
        headers=owner["headers"],
        data={"target_business_name": f"Restored Tenant {unique_suffix}"},
        files={"file": ("backup.json", backup_file, "application/json")},
    )
    assert preview_response.status_code == 200, preview_response.text
    preview = preview_response.json()
    assert preview["restore_mode"] == "new_tenant"
    assert preview["counts"]["customers"] >= 1
    assert preview["counts"]["products"] >= 1
    assert preview["skipped_tables"] == ["audit_logs"]
    assert preview["target_slug"].startswith(f"restored-tenant-{unique_suffix}")

    restore_response = client.post(
        "/backups/tenant/restore",
        headers=owner["headers"],
        data={"target_business_name": f"Restored Tenant {unique_suffix}"},
        files={"file": ("backup.json", backup_file, "application/json")},
    )
    assert restore_response.status_code == 200, restore_response.text
    restored = restore_response.json()
    assert restored["status"] == "restored"
    assert restored["tenant"]["id"] != owner["tenant"]["id"]
    assert restored["counts"]["customers"] >= 1
    assert restored["counts"]["products"] >= 1

    restored_headers = {**owner["headers"], "X-Tenant-Id": restored["tenant"]["id"]}
    customers_response = client.get("/customers", headers=restored_headers)
    assert customers_response.status_code == 200, customers_response.text
    restored_customers = customers_response.json()
    assert any(item["name"] == customer["name"] and item["id"] != customer["id"] for item in restored_customers)

    products_response = client.get("/products", headers=restored_headers)
    assert products_response.status_code == 200, products_response.text
    restored_products = products_response.json()
    assert any(item["name"] == product["name"] and item["id"] != product["id"] for item in restored_products)

    audit_response = client.get("/audit-logs", headers=restored_headers, params={"entity_type": "tenants"})
    assert audit_response.status_code == 200, audit_response.text
    assert any(log["action"] == "Created tenant from backup restore" for log in audit_response.json())


def test_tenant_usage_reports_plan_limits(client, register_tenant, unique_suffix):
    owner = register_tenant(f"usage-{unique_suffix}")
    create_customer(client, owner["headers"], f"usage-{unique_suffix}")
    create_product(client, owner["headers"], f"usage-{unique_suffix}")

    response = client.get("/tenants/usage", headers=owner["headers"])
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["plan_key"] == "free"
    assert payload["plan_status"] == "active"
    assert payload["usage"]["customers"]["used"] >= 1
    assert payload["usage"]["customers"]["limit"] == PLANS["free"].limits["customers"]
    assert payload["usage"]["products"]["used"] >= 1
    assert payload["usage"]["team_members"]["used"] >= 1


def test_free_plan_blocks_customer_creation_above_limit(client, register_tenant, unique_suffix):
    owner = register_tenant(f"limit-{unique_suffix}")
    limit = PLANS["free"].limits["customers"]
    assert isinstance(limit, int)
    with SessionLocal() as db:
        tenant_id = uuid.UUID(owner["tenant"]["id"])
        existing = db.scalar(select(Customer).where(Customer.tenant_id == tenant_id).limit(1))
        if existing is None:
            db.add(
                Customer(
                    tenant_id=tenant_id,
                    name="Seed limit customer",
                    email=f"seed-limit-{unique_suffix}@example.com",
                )
            )
            db.flush()
        current_count = db.query(Customer).filter(Customer.tenant_id == tenant_id).count()
        for index in range(current_count, limit):
            db.add(
                Customer(
                    tenant_id=tenant_id,
                    name=f"Limit Customer {index}",
                    email=f"limit-{index}-{unique_suffix}@example.com",
                )
            )
        db.commit()

    blocked_response = client.post(
        "/customers",
        headers=owner["headers"],
        json={"name": "Blocked Customer", "email": f"blocked-{unique_suffix}@example.com"},
    )
    assert blocked_response.status_code == 402
    assert blocked_response.json()["detail"] == "Free plan limit reached for customers"


def test_suspended_tenant_cannot_write_but_can_read_audit(client, register_tenant, unique_suffix):
    owner = register_tenant(f"suspended-{unique_suffix}")
    with SessionLocal() as db:
        tenant = db.get(Tenant, uuid.UUID(owner["tenant"]["id"]))
        tenant.plan_status = "suspended"
        db.commit()

    blocked_response = client.post(
        "/customers",
        headers=owner["headers"],
        json={"name": "Suspended Customer", "email": f"suspended-{unique_suffix}@example.com"},
    )
    assert blocked_response.status_code == 403
    assert blocked_response.json()["detail"] == "Tenant plan is suspended"

    audit_response = client.get("/audit-logs", headers=owner["headers"])
    assert audit_response.status_code == 200, audit_response.text


def test_duplicate_employee_phone_returns_conflict(client, register_tenant, unique_suffix):
    owner = register_tenant(f"duplicate-{unique_suffix}")
    phone = f"9{abs(hash(unique_suffix)) % 1_000_000_000:09d}"

    first_response = client.post(
        "/team/members",
        headers=owner["headers"],
        json={
            "name": "First Employee",
            "email": f"first-{unique_suffix}@example.com",
            "phone": phone,
            "password": "password123",
            "role_key": "staff",
        },
    )
    assert first_response.status_code == 201, first_response.text

    duplicate_response = client.post(
        "/team/members",
        headers=owner["headers"],
        json={
            "name": "Second Employee",
            "email": f"second-{unique_suffix}@example.com",
            "phone": phone,
            "password": "password123",
            "role_key": "staff",
        },
    )
    assert duplicate_response.status_code == 409
    assert duplicate_response.json()["detail"] == "Phone is already used by another user"


def test_customer_group_notification_targets_only_group_members(client, register_tenant, unique_suffix):
    owner = register_tenant(f"group-{unique_suffix}")
    vip_customer = create_customer(client, owner["headers"], f"vip-{unique_suffix}", customer_group="vip")
    route_customer = create_customer(client, owner["headers"], f"route-{unique_suffix}", customer_group="route-a")

    notification_response = client.post(
        "/notifications",
        headers=owner["headers"],
        json={
            "channel": "whatsapp",
            "audience": "customer_group",
            "customer_group": "vip",
            "message": "VIP rate update is ready.",
            "status": "draft",
        },
    )
    assert notification_response.status_code == 201, notification_response.text
    notification = notification_response.json()
    assert notification["customer_group"] == "vip"
    assert notification["recipient_count"] == 1
    assert notification["recipient_customer_ids"] == [vip_customer["id"]]
    assert route_customer["id"] not in notification["recipient_customer_ids"]


def test_customer_groups_can_be_managed_and_assigned(client, register_tenant, unique_suffix):
    owner = register_tenant(f"group-manage-{unique_suffix}")
    customer = create_customer(client, owner["headers"], f"move-{unique_suffix}", customer_group="general")

    create_group_response = client.post(
        "/customer-groups",
        headers=owner["headers"],
        json={"name": "vip accounts", "description": "Priority buyers"},
    )
    assert create_group_response.status_code == 201, create_group_response.text
    group = create_group_response.json()
    assert group["name"] == "vip accounts"
    assert group["customer_count"] == 0

    move_response = client.post(
        f"/customer-groups/{group['id']}/customers",
        headers=owner["headers"],
        json={"customer_ids": [customer["id"]]},
    )
    assert move_response.status_code == 200, move_response.text
    assert move_response.json()["customer_count"] == 1

    archive_blocked_response = client.delete(f"/customer-groups/{group['id']}", headers=owner["headers"])
    assert archive_blocked_response.status_code == 409

    rename_response = client.patch(
        f"/customer-groups/{group['id']}",
        headers=owner["headers"],
        json={"name": "premium buyers"},
    )
    assert rename_response.status_code == 200, rename_response.text
    assert rename_response.json()["name"] == "premium buyers"

    customers_response = client.get("/customers", headers=owner["headers"])
    assert customers_response.status_code == 200, customers_response.text
    moved_customer = next(item for item in customers_response.json() if item["id"] == customer["id"])
    assert moved_customer["customer_group"] == "premium buyers"

    notification_response = client.post(
        "/notifications",
        headers=owner["headers"],
        json={
            "channel": "whatsapp",
            "audience": "customer_group",
            "customer_group": "premium buyers",
            "message": "Premium buyer update.",
            "status": "draft",
        },
    )
    assert notification_response.status_code == 201, notification_response.text
    assert notification_response.json()["recipient_customer_ids"] == [customer["id"]]


def test_notification_templates_can_be_saved_previewed_and_archived(client, register_tenant, unique_suffix):
    owner = register_tenant(f"template-{unique_suffix}")
    customer = create_customer(client, owner["headers"], f"template-{unique_suffix}", customer_group="vip")

    create_response = client.post(
        "/notifications/templates",
        headers=owner["headers"],
        json={
            "name": "VIP price update",
            "template_type": "price_message",
            "channel": "whatsapp",
            "body": "Hello {customer_name}, {business_name} has an update for {customer_group}.",
        },
    )
    assert create_response.status_code == 201, create_response.text
    template = create_response.json()
    assert template["name"] == "VIP price update"
    assert template["is_active"] is True

    preview_response = client.post(
        "/notifications/templates/preview",
        headers=owner["headers"],
        json={"body": template["body"], "customer_id": customer["id"]},
    )
    assert preview_response.status_code == 200, preview_response.text
    preview = preview_response.json()
    assert f"Customer template-{unique_suffix}" in preview["rendered_message"]
    assert owner["tenant"]["business_name"] in preview["rendered_message"]
    assert "vip" in preview["rendered_message"]

    archive_response = client.delete(f"/notifications/templates/{template['id']}", headers=owner["headers"])
    assert archive_response.status_code == 200, archive_response.text
    assert archive_response.json()["is_active"] is False


def test_customer_csv_export_and_import_with_row_errors(client, register_tenant, unique_suffix):
    owner = register_tenant(f"csv-{unique_suffix}")
    existing = create_customer(client, owner["headers"], f"existing-{unique_suffix}", customer_group="general")

    export_response = client.get("/customers/export", headers=owner["headers"])
    assert export_response.status_code == 200, export_response.text
    assert "text/csv" in export_response.headers["content-type"]
    assert "name,phone,email,location,customer_type,customer_group" in export_response.text
    assert existing["email"] in export_response.text

    csv_text = (
        "name,phone,email,location,customer_type,customer_group,notification_preference,notes\n"
        f"Imported One,,imported-one-{unique_suffix}@example.com,Kochi,retail,vip,whatsapp,First import\n"
        f"Duplicate Email,,{existing['email']},Kochi,retail,vip,whatsapp,Should fail\n"
        f"Imported Two,,imported-two-{unique_suffix}@example.com,Kottayam,wholesale,route-a,email,Second import\n"
    )
    import_response = client.post(
        "/customers/import",
        headers=owner["headers"],
        files={"file": ("customers.csv", csv_text, "text/csv")},
    )
    assert import_response.status_code == 200, import_response.text
    payload = import_response.json()
    assert payload["created"] == 2
    assert payload["failed"] == 1
    assert payload["errors"][0]["row"] == 3
    assert payload["errors"][0]["field"] == "email"

    customers_response = client.get("/customers", headers=owner["headers"])
    assert customers_response.status_code == 200, customers_response.text
    customers = customers_response.json()
    assert any(customer["email"] == f"imported-one-{unique_suffix}@example.com" and customer["customer_group"] == "vip" for customer in customers)
    assert any(customer["email"] == f"imported-two-{unique_suffix}@example.com" and customer["customer_group"] == "route-a" for customer in customers)
