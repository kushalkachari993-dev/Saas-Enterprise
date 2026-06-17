from collections.abc import Callable
import os
from uuid import uuid4

import httpx
import pytest


@pytest.fixture(scope="session")
def client() -> httpx.Client:
    base_url = os.getenv("TRADEOS_TEST_BASE_URL", "http://127.0.0.1:8000")
    with httpx.Client(base_url=base_url, timeout=5.0) as api_client:
        try:
            health = api_client.get("/health")
        except httpx.HTTPError as exc:
            pytest.skip(f"Test API is not reachable at {base_url}: {exc}")
        if health.status_code != 200:
            pytest.skip(f"Test API at {base_url} is not healthy: {health.status_code}")
        try:
            readiness = api_client.post("/auth/dev-seed")
        except httpx.TimeoutException as exc:
            pytest.skip(f"Test API database is not responding at {base_url}: {exc}")
        except httpx.HTTPError as exc:
            pytest.skip(f"Test API database readiness check failed at {base_url}: {exc}")
        if readiness.status_code >= 500:
            pytest.skip(f"Test API database readiness check failed: {readiness.status_code} {readiness.text}")
        yield api_client


@pytest.fixture()
def unique_suffix() -> str:
    return uuid4().hex[:12]


@pytest.fixture()
def auth_headers(client: httpx.Client) -> Callable[[str], dict[str, str]]:
    def build(token: str) -> dict[str, str]:
        return {"Authorization": f"Bearer {token}"}

    return build


@pytest.fixture()
def register_tenant(client: httpx.Client, auth_headers: Callable[[str], dict[str, str]]) -> Callable[[str], dict]:
    def register(label: str) -> dict:
        response = client.post(
            "/auth/register",
            json={
                "owner_name": f"Owner {label}",
                "business_name": f"Tenant {label}",
                "email": f"owner-{label}@example.com",
                "password": "password123",
                "phone": None,
                "location": "Test City",
            },
        )
        assert response.status_code == 201, response.text
        token = response.json()["access_token"]
        headers = auth_headers(token)
        context_response = client.get("/tenants/current", headers=headers)
        assert context_response.status_code == 200, context_response.text
        return {
            "token": token,
            "headers": headers,
            "tenant": context_response.json()["tenant"],
            "role": context_response.json()["role"],
            "permissions": context_response.json()["permissions"],
        }

    return register
