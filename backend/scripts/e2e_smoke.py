import uuid

import httpx


FRONTEND = "http://127.0.0.1:4174"
BACKEND = "http://127.0.0.1:8010"


def assert_ok(name: str, response: httpx.Response, expected: int = 200) -> None:
    if response.status_code != expected:
        raise AssertionError(f"{name} expected {expected}, got {response.status_code}: {response.text[:500]}")
    print(f"PASS {name}: {response.status_code}")


def main() -> None:
    ui = httpx.get(f"{FRONTEND}/fastapi.html", timeout=5)
    assert_ok("frontend fastapi.html loads", ui)

    js = httpx.get(f"{FRONTEND}/fastapi-app.js", timeout=5)
    assert_ok("frontend fastapi-app.js loads", js)
    if 'credentials: "include"' not in js.text:
        raise AssertionError("frontend JS does not include credentialed fetch calls")
    if "tradeos_fastapi_token" in js.text:
        raise AssertionError("frontend JS still references localStorage auth token key")
    print("PASS frontend uses cookie credentials and no localStorage auth token key")

    with httpx.Client(base_url=BACKEND, timeout=10) as client:
        health = client.get("/health", headers={"X-Request-ID": "e2e-smoke"})
        assert_ok("backend health", health)
        if health.headers.get("X-Request-ID") != "e2e-smoke":
            raise AssertionError("backend did not echo X-Request-ID")
        print("PASS request id is echoed")

        seed = client.post("/auth/dev-seed")
        assert_ok("dev seed login", seed)
        set_cookie = seed.headers.get("set-cookie", "")
        if "tradeos_access_token=" not in set_cookie or "HttpOnly" not in set_cookie:
            raise AssertionError(f"auth cookie missing/unsafe: {set_cookie}")
        print("PASS auth cookie set with HttpOnly")

        me = client.get("/auth/me")
        assert_ok("cookie-only auth/me", me)
        print(f"PASS signed in as {me.json()['email']}")

        tenant = client.get("/tenants/current")
        assert_ok("tenant context loads", tenant)
        tenant_payload = tenant.json()
        print(f"PASS tenant {tenant_payload['tenant']['business_name']} role {tenant_payload['role']}")

        usage = client.get("/tenants/usage")
        assert_ok("tenant usage loads", usage)
        if "customers" not in usage.json()["usage"]:
            raise AssertionError("tenant usage did not include customer limits")
        print("PASS tenant usage includes plan limits")

        for path in [
            "/customers",
            "/customer-groups",
            "/products",
            "/daily-prices",
            "/inventory/summary",
            "/payments/summary",
            "/notifications/logs",
            "/team/roles",
        ]:
            assert_ok(f"GET {path}", client.get(path))

        suffix = uuid.uuid4().hex[:12]
        phone = "9" + "".join(str(ord(char) % 10) for char in suffix)[:9]
        blocked_create = client.post(
            "/customers",
            json={
                "name": f"E2E Cookie Customer {suffix}",
                "phone": phone,
                "email": f"e2e-cookie-{suffix}@example.com",
                "location": "Kottayam",
                "customer_type": "retail",
                "customer_group": "e2e-smoke",
                "notification_preference": "whatsapp",
                "notes": "Created by E2E smoke test",
            },
        )
        if blocked_create.status_code != 403:
            raise AssertionError(f"cookie write without CSRF expected 403, got {blocked_create.status_code}: {blocked_create.text}")
        print("PASS cookie create without CSRF is blocked")

        csrf = client.get("/auth/csrf")
        assert_ok("csrf token fetch", csrf)
        csrf_token = csrf.json()["csrf_token"]

        created = client.post(
            "/customers",
            headers={"X-CSRF-Token": csrf_token},
            json={
                "name": f"E2E Cookie Customer {suffix}",
                "phone": phone,
                "email": f"e2e-cookie-{suffix}@example.com",
                "location": "Kottayam",
                "customer_type": "retail",
                "customer_group": "e2e-smoke",
                "notification_preference": "whatsapp",
                "notes": "Created by E2E smoke test",
            },
        )
        assert_ok("create customer with cookie auth", created, 201)
        customer_id = created.json()["id"]
        print(f"PASS customer created {customer_id}")

        customers = client.get("/customers")
        assert_ok("customer list after create", customers)
        if not any(item["id"] == customer_id for item in customers.json()):
            raise AssertionError("created customer was not returned in customer list")
        print("PASS created customer appears in list")

        blocked_logout = client.post("/auth/logout")
        if blocked_logout.status_code != 403:
            raise AssertionError(f"logout without CSRF expected 403, got {blocked_logout.status_code}: {blocked_logout.text}")
        print("PASS cookie write without CSRF is blocked")

        logout = client.post("/auth/logout", headers={"X-CSRF-Token": csrf_token})
        assert_ok("logout with cookie auth", logout)
        if "tradeos_access_token=" not in logout.headers.get("set-cookie", ""):
            raise AssertionError("logout did not send auth cookie clearing header")
        print("PASS logout clears cookie")

        revoked = client.get("/auth/me")
        if revoked.status_code != 401:
            raise AssertionError(f"auth/me after logout expected 401, got {revoked.status_code}: {revoked.text}")
        print("PASS session revoked after logout: 401")

        metrics = client.get("/metrics")
        assert_ok("metrics endpoint", metrics)
        if "tradeos_http_requests_total" not in metrics.text or 'path="/health"' not in metrics.text:
            raise AssertionError("metrics endpoint did not expose expected counters")
        print("PASS metrics expose request counters")

    print("E2E SMOKE PASSED")


if __name__ == "__main__":
    main()
