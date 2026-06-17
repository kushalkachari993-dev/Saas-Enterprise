import httpx

from app.core.config import settings
from app.core.mfa import totp_code


def test_register_rejects_short_password(client, unique_suffix):
    response = client.post(
        "/auth/register",
        json={
            "owner_name": "Short Password",
            "business_name": f"Short Password {unique_suffix}",
            "email": f"short-password-{unique_suffix}@example.com",
            "password": "short",
            "phone": None,
            "location": "Test City",
        },
    )
    assert response.status_code == 422
    assert "Password must be at least 10 characters" in response.text


def test_password_reset_allows_login_with_new_password_and_consumes_token(client, unique_suffix):
    email = f"reset-{unique_suffix}@example.com"
    register_response = client.post(
        "/auth/register",
        json={
            "owner_name": "Reset Owner",
            "business_name": f"Reset Tenant {unique_suffix}",
            "email": email,
            "password": "password123",
            "phone": None,
            "location": "Test City",
        },
    )
    assert register_response.status_code == 201, register_response.text

    request_response = client.post("/auth/password-reset/request", json={"email": email})
    assert request_response.status_code == 200, request_response.text
    reset_token = request_response.json()["reset_token"]
    assert reset_token

    confirm_response = client.post(
        "/auth/password-reset/confirm",
        json={"token": reset_token, "new_password": "newpassword123"},
    )
    assert confirm_response.status_code == 200, confirm_response.text

    old_login_response = client.post("/auth/login", json={"email": email, "password": "password123"})
    assert old_login_response.status_code == 401

    new_login_response = client.post("/auth/login", json={"email": email, "password": "newpassword123"})
    assert new_login_response.status_code == 200, new_login_response.text

    reuse_response = client.post(
        "/auth/password-reset/confirm",
        json={"token": reset_token, "new_password": "anotherpassword123"},
    )
    assert reuse_response.status_code == 400
    assert reuse_response.json()["detail"] == "Invalid or expired reset token"


def test_password_reset_request_does_not_reveal_missing_accounts(client, unique_suffix):
    response = client.post("/auth/password-reset/request", json={"email": f"missing-{unique_suffix}@example.com"})
    assert response.status_code == 200
    assert response.json()["reset_token"] is None


def test_change_password_requires_current_password(client, register_tenant, unique_suffix):
    owner = register_tenant(f"change-password-{unique_suffix}")
    email = f"owner-change-password-{unique_suffix}@example.com"

    bad_response = client.post(
        "/auth/change-password",
        headers=owner["headers"],
        json={"current_password": "wrongpassword", "new_password": "newpassword123"},
    )
    assert bad_response.status_code == 400
    assert bad_response.json()["detail"] == "Current password is incorrect"

    good_response = client.post(
        "/auth/change-password",
        headers=owner["headers"],
        json={"current_password": "password123", "new_password": "newpassword123"},
    )
    assert good_response.status_code == 200, good_response.text

    old_login_response = client.post("/auth/login", json={"email": email, "password": "password123"})
    assert old_login_response.status_code == 401

    new_login_response = client.post("/auth/login", json={"email": email, "password": "newpassword123"})
    assert new_login_response.status_code == 200, new_login_response.text


def test_login_creates_revocable_session(client, register_tenant, unique_suffix):
    owner = register_tenant(f"session-{unique_suffix}")
    email = f"owner-session-{unique_suffix}@example.com"

    login_response = client.post("/auth/login", json={"email": email, "password": "password123"})
    assert login_response.status_code == 200, login_response.text
    token_payload = login_response.json()
    assert token_payload["session_id"]
    headers = {"Authorization": f"Bearer {token_payload['access_token']}"}

    sessions_response = client.get("/auth/sessions", headers=headers)
    assert sessions_response.status_code == 200, sessions_response.text
    assert any(session["id"] == token_payload["session_id"] and session["revoked_at"] is None for session in sessions_response.json())

    logout_response = client.post("/auth/logout", headers=headers)
    assert logout_response.status_code == 200, logout_response.text

    revoked_response = client.get("/auth/me", headers=headers)
    assert revoked_response.status_code == 401
    assert revoked_response.json()["detail"] == "Session is expired or revoked"


def test_auth_cookie_allows_browser_session_and_logout(client, unique_suffix):
    email = f"cookie-session-{unique_suffix}@example.com"
    with httpx.Client(base_url=client.base_url, timeout=5.0) as browser_client:
        register_response = browser_client.post(
            "/auth/register",
            json={
                "owner_name": "Cookie Owner",
                "business_name": f"Cookie Tenant {unique_suffix}",
                "email": email,
                "password": "password123",
                "phone": None,
                "location": "Test City",
            },
        )
        assert register_response.status_code == 201, register_response.text
        set_cookie = register_response.headers["set-cookie"]
        assert f"{settings.auth_cookie_name}=" in set_cookie
        assert "HttpOnly" in set_cookie
        assert "SameSite=lax" in set_cookie

        me_response = browser_client.get("/auth/me")
        assert me_response.status_code == 200, me_response.text
        assert me_response.json()["email"] == email

        blocked_logout_response = browser_client.post("/auth/logout")
        assert blocked_logout_response.status_code == 403
        assert blocked_logout_response.json()["detail"] == "CSRF token is missing or invalid"

        csrf_response = browser_client.get("/auth/csrf")
        assert csrf_response.status_code == 200, csrf_response.text
        csrf_token = csrf_response.json()["csrf_token"]

        logout_response = browser_client.post("/auth/logout", headers={"X-CSRF-Token": csrf_token})
        assert logout_response.status_code == 200, logout_response.text
        assert settings.auth_cookie_name in logout_response.headers["set-cookie"]

        revoked_response = browser_client.get("/auth/me")
        assert revoked_response.status_code == 401


def test_bearer_token_write_does_not_require_csrf(client, register_tenant, unique_suffix):
    owner = register_tenant(f"bearer-csrf-{unique_suffix}")
    response = client.post(
        "/customers",
        headers=owner["headers"],
        json={
            "name": f"Bearer CSRF Customer {unique_suffix}",
            "phone": None,
            "email": f"bearer-csrf-{unique_suffix}@example.com",
            "location": "Test City",
            "customer_type": "retail",
            "customer_group": "general",
            "notification_preference": "whatsapp",
            "notes": None,
        },
    )
    assert response.status_code == 201, response.text


def test_session_can_be_revoked_by_id(client, register_tenant, unique_suffix):
    register_tenant(f"revoke-session-{unique_suffix}")
    email = f"owner-revoke-session-{unique_suffix}@example.com"

    first_login = client.post("/auth/login", json={"email": email, "password": "password123"})
    second_login = client.post("/auth/login", json={"email": email, "password": "password123"})
    assert first_login.status_code == 200, first_login.text
    assert second_login.status_code == 200, second_login.text

    first_headers = {"Authorization": f"Bearer {first_login.json()['access_token']}"}
    second_headers = {"Authorization": f"Bearer {second_login.json()['access_token']}"}
    revoke_response = client.delete(f"/auth/sessions/{second_login.json()['session_id']}", headers=first_headers)
    assert revoke_response.status_code == 200, revoke_response.text

    assert client.get("/auth/me", headers=first_headers).status_code == 200
    assert client.get("/auth/me", headers=second_headers).status_code == 401


def test_mfa_setup_confirm_login_recovery_and_disable(client, register_tenant, unique_suffix):
    owner = register_tenant(f"mfa-{unique_suffix}")
    email = f"owner-mfa-{unique_suffix}@example.com"

    setup_response = client.post("/auth/mfa/setup", headers=owner["headers"])
    assert setup_response.status_code == 200, setup_response.text
    setup = setup_response.json()
    assert setup["secret"]
    assert setup["provisioning_uri"].startswith("otpauth://totp/")

    bad_confirm_response = client.post("/auth/mfa/confirm", headers=owner["headers"], json={"code": "000000"})
    assert bad_confirm_response.status_code == 400

    confirm_response = client.post("/auth/mfa/confirm", headers=owner["headers"], json={"code": totp_code(setup["secret"])})
    assert confirm_response.status_code == 200, confirm_response.text
    recovery_codes = confirm_response.json()["recovery_codes"]
    assert len(recovery_codes) == 8

    missing_mfa_response = client.post("/auth/login", json={"email": email, "password": "password123"})
    assert missing_mfa_response.status_code == 200, missing_mfa_response.text
    assert missing_mfa_response.json()["mfa_required"] is True
    assert missing_mfa_response.json()["access_token"] is None

    bad_mfa_response = client.post("/auth/login", json={"email": email, "password": "password123", "mfa_code": "000000"})
    assert bad_mfa_response.status_code == 401
    assert bad_mfa_response.json()["detail"] == "Invalid MFA code"

    good_mfa_response = client.post("/auth/login", json={"email": email, "password": "password123", "mfa_code": totp_code(setup["secret"])})
    assert good_mfa_response.status_code == 200, good_mfa_response.text
    assert good_mfa_response.json()["access_token"]

    recovery_login_response = client.post("/auth/login", json={"email": email, "password": "password123", "recovery_code": recovery_codes[0]})
    assert recovery_login_response.status_code == 200, recovery_login_response.text

    reused_recovery_response = client.post("/auth/login", json={"email": email, "password": "password123", "recovery_code": recovery_codes[0]})
    assert reused_recovery_response.status_code == 401

    disable_headers = {"Authorization": f"Bearer {good_mfa_response.json()['access_token']}"}
    disable_response = client.post(
        "/auth/mfa/disable",
        headers=disable_headers,
        json={"current_password": "password123", "code": totp_code(setup["secret"])},
    )
    assert disable_response.status_code == 200, disable_response.text

    plain_login_response = client.post("/auth/login", json={"email": email, "password": "password123"})
    assert plain_login_response.status_code == 200, plain_login_response.text
    assert plain_login_response.json()["mfa_required"] is False
