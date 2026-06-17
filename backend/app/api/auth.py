from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
import uuid

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.csrf import clear_csrf_cookie, new_csrf_token, set_csrf_cookie
from app.core.database import get_db
from app.core.mfa import generate_recovery_codes, generate_totp_secret, hash_recovery_code, provisioning_uri, verify_totp
from app.core.security import create_access_token, decode_access_token, generate_reset_token, hash_password, hash_reset_token, verify_password
from app.models.commerce import DailyPrice, Product
from app.models.tenant import Tenant, TenantUser
from app.models.user import PasswordResetToken, Role, User, UserSession
from app.schemas.auth import ChangePasswordRequest, CurrentUserResponse, LoginRequest, MessageResponse, MfaConfirmRequest, MfaConfirmResponse, MfaDisableRequest, MfaSetupResponse, PasswordResetConfirmRequest, PasswordResetRequest, PasswordResetRequestResponse, RegisterRequest, SessionResponse, TokenResponse
from app.services.audit import write_audit
from app.utils.slug import slugify


router = APIRouter()
RESET_TOKEN_EXPIRE_MINUTES = 30


def get_or_create_role(db: Session, key: str, name: str) -> Role:
    role = db.scalar(select(Role).where(Role.key == key))
    if role:
        return role
    role = Role(key=key, name=name)
    db.add(role)
    db.flush()
    return role


def create_user_session(db: Session, user: User, request: Request | None = None) -> UserSession:
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
    session = UserSession(
        user_id=user.id,
        ip_address=request.client.host if request and request.client else None,
        user_agent=request.headers.get("user-agent")[:500] if request else None,
        expires_at=expires_at,
    )
    db.add(session)
    db.flush()
    return session


def token_for_session(user: User, session: UserSession) -> TokenResponse:
    return TokenResponse(access_token=create_access_token(str(user.id), {"sid": str(session.id)}), session_id=str(session.id))


def set_auth_cookie(response: Response, token: str | None) -> None:
    if not token:
        return
    response.set_cookie(
        key=settings.auth_cookie_name,
        value=token,
        max_age=settings.access_token_expire_minutes * 60,
        httponly=True,
        secure=settings.auth_cookie_secure,
        samesite=settings.auth_cookie_samesite,
        path="/",
    )


def clear_auth_cookie(response: Response) -> None:
    response.delete_cookie(key=settings.auth_cookie_name, path="/")


def verify_mfa_or_recovery(user: User, *, code: str | None = None, recovery_code: str | None = None) -> bool:
    if code and user.mfa_secret and verify_totp(user.mfa_secret, code):
        return True
    if recovery_code:
        recovery_hash = hash_recovery_code(recovery_code)
        hashes = list(user.mfa_recovery_hashes or [])
        if recovery_hash in hashes:
            hashes.remove(recovery_hash)
            user.mfa_recovery_hashes = hashes
            return True
    return False


def session_response(session: UserSession) -> SessionResponse:
    return SessionResponse(
        id=str(session.id),
        ip_address=session.ip_address,
        user_agent=session.user_agent,
        expires_at=session.expires_at.isoformat(),
        revoked_at=session.revoked_at.isoformat() if session.revoked_at else None,
        created_at=session.created_at.isoformat() if session.created_at else "",
    )


@router.get("/csrf")
def csrf(response: Response) -> dict[str, str]:
    token = new_csrf_token()
    set_csrf_cookie(response, token)
    return {"csrf_token": token}


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, response: Response, db: Session = Depends(get_db)) -> TokenResponse:
    existing = db.scalar(select(User).where(User.email == payload.email))
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    user = User(
        name=payload.owner_name,
        email=str(payload.email),
        phone=payload.phone,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.flush()

    base_slug = slugify(payload.business_name)
    slug = base_slug
    suffix = 2
    while db.scalar(select(Tenant).where(Tenant.slug == slug)):
        slug = f"{base_slug}-{suffix}"
        suffix += 1

    tenant = Tenant(
        business_name=payload.business_name,
        slug=slug,
        industry=payload.industry,
        contact_phone=payload.phone,
        whatsapp_phone=payload.phone,
        location=payload.location,
    )
    db.add(tenant)
    db.flush()

    owner_role = get_or_create_role(db, "business_owner", "Business Owner")
    db.add(TenantUser(tenant_id=tenant.id, user_id=user.id, role_id=owner_role.id))
    session = create_user_session(db, user, request)
    write_audit(db, tenant_id=tenant.id, actor_user_id=user.id, action="Created tenant workspace", entity_type="tenants", entity_id=tenant.id)
    db.commit()

    token_response = token_for_session(user, session)
    set_auth_cookie(response, token_response.access_token)
    return token_response


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)) -> TokenResponse:
    user = db.scalar(select(User).where(User.email == payload.email))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if user.disabled_at:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User is disabled")
    if user.mfa_enabled and not verify_mfa_or_recovery(user, code=payload.mfa_code, recovery_code=payload.recovery_code):
        if not payload.mfa_code and not payload.recovery_code:
            return TokenResponse(mfa_required=True)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid MFA code")
    session = create_user_session(db, user, request)
    db.commit()
    token_response = token_for_session(user, session)
    set_auth_cookie(response, token_response.access_token)
    return token_response


@router.post("/password-reset/request", response_model=PasswordResetRequestResponse)
def request_password_reset(payload: PasswordResetRequest, db: Session = Depends(get_db)) -> PasswordResetRequestResponse:
    user = db.scalar(select(User).where(User.email == str(payload.email)))
    message = "If an account exists, password reset instructions have been prepared."
    if not user or user.disabled_at:
        return PasswordResetRequestResponse(message=message)

    token = generate_reset_token()
    reset = PasswordResetToken(
        user_id=user.id,
        token_hash=hash_reset_token(token),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=RESET_TOKEN_EXPIRE_MINUTES),
    )
    db.add(reset)
    db.commit()
    return PasswordResetRequestResponse(
        message=message,
        reset_token=token if settings.environment != "production" else None,
    )


@router.post("/password-reset/confirm", response_model=MessageResponse)
def confirm_password_reset(payload: PasswordResetConfirmRequest, db: Session = Depends(get_db)) -> MessageResponse:
    reset = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token_hash == hash_reset_token(payload.token)))
    now = datetime.now(timezone.utc)
    if not reset or reset.consumed_at or reset.expires_at < now:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token")

    user = db.get(User, reset.user_id)
    if not user or user.disabled_at:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token")

    user.password_hash = hash_password(payload.new_password)
    reset.consumed_at = now
    user.mfa_secret = None
    user.mfa_enabled = False
    user.mfa_recovery_hashes = []
    db.query(UserSession).filter(UserSession.user_id == user.id, UserSession.revoked_at.is_(None)).update({UserSession.revoked_at: now}, synchronize_session=False)
    db.commit()
    return MessageResponse(message="Password has been reset")


@router.post("/change-password", response_model=MessageResponse)
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")
    current_user.password_hash = hash_password(payload.new_password)
    db.query(UserSession).filter(UserSession.user_id == current_user.id, UserSession.revoked_at.is_(None)).update({UserSession.revoked_at: datetime.now(timezone.utc)}, synchronize_session=False)
    db.commit()
    return MessageResponse(message="Password has been changed")


@router.post("/mfa/setup", response_model=MfaSetupResponse)
def setup_mfa(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> MfaSetupResponse:
    if current_user.mfa_enabled:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="MFA is already enabled")
    secret = generate_totp_secret()
    current_user.mfa_secret = secret
    current_user.mfa_enabled = False
    current_user.mfa_recovery_hashes = []
    db.commit()
    return MfaSetupResponse(secret=secret, provisioning_uri=provisioning_uri(secret=secret, account_name=current_user.email or str(current_user.id)))


@router.post("/mfa/confirm", response_model=MfaConfirmResponse)
def confirm_mfa(payload: MfaConfirmRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> MfaConfirmResponse:
    if not current_user.mfa_secret or not verify_totp(current_user.mfa_secret, payload.code):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid MFA code")
    recovery_codes = generate_recovery_codes()
    current_user.mfa_enabled = True
    current_user.mfa_recovery_hashes = [hash_recovery_code(code) for code in recovery_codes]
    db.commit()
    return MfaConfirmResponse(message="MFA has been enabled", recovery_codes=recovery_codes)


@router.post("/mfa/disable", response_model=MessageResponse)
def disable_mfa(payload: MfaDisableRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> MessageResponse:
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")
    if current_user.mfa_enabled and not verify_mfa_or_recovery(current_user, code=payload.code, recovery_code=payload.recovery_code):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid MFA code")
    current_user.mfa_secret = None
    current_user.mfa_enabled = False
    current_user.mfa_recovery_hashes = []
    db.commit()
    return MessageResponse(message="MFA has been disabled")


def session_id_from_token_sources(authorization: str | None, auth_cookie: str | None) -> uuid.UUID:
    token = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1]
    elif auth_cookie:
        token = auth_cookie
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing auth token")
    try:
        payload = decode_access_token(token)
        return uuid.UUID(payload["sid"])
    except (KeyError, ValueError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid auth token")


@router.get("/sessions", response_model=list[SessionResponse])
def list_sessions(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[SessionResponse]:
    sessions = list(db.scalars(select(UserSession).where(UserSession.user_id == current_user.id).order_by(UserSession.created_at.desc()).limit(20)))
    return [session_response(session) for session in sessions]


@router.post("/logout", response_model=MessageResponse)
def logout(
    response: Response,
    authorization: str | None = Header(default=None),
    auth_cookie: str | None = Cookie(default=None, alias=settings.auth_cookie_name),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    session_id = session_id_from_token_sources(authorization, auth_cookie)
    session = db.get(UserSession, session_id)
    if session and session.user_id == current_user.id and not session.revoked_at:
        session.revoked_at = datetime.now(timezone.utc)
        db.commit()
    clear_auth_cookie(response)
    clear_csrf_cookie(response)
    return MessageResponse(message="Logged out")


@router.delete("/sessions/{session_id}", response_model=MessageResponse)
def revoke_session(
    session_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    session = db.scalar(select(UserSession).where(UserSession.id == session_id, UserSession.user_id == current_user.id))
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    session.revoked_at = datetime.now(timezone.utc)
    db.commit()
    return MessageResponse(message="Session revoked")


@router.get("/me", response_model=CurrentUserResponse)
def me(current_user: User = Depends(get_current_user)) -> CurrentUserResponse:
    return CurrentUserResponse(
        id=str(current_user.id),
        name=current_user.name,
        email=current_user.email,
        is_platform_admin=current_user.is_platform_admin,
        mfa_enabled=current_user.mfa_enabled,
    )


@router.post("/dev-seed", response_model=TokenResponse)
def dev_seed(request: Request, response: Response, db: Session = Depends(get_db)) -> TokenResponse:
    if settings.environment == "production":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    owner_role = get_or_create_role(db, "business_owner", "Business Owner")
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
            plan_key="business",
            plan_status="active",
            contact_phone="+91 98765 41020",
            whatsapp_phone="+91 98765 41020",
            location="Kottayam, Kerala",
        )
        db.add(tenant)
        db.flush()
    else:
        tenant.plan_key = "business"
        tenant.plan_status = "active"

    membership = db.scalar(select(TenantUser).where(TenantUser.tenant_id == tenant.id, TenantUser.user_id == user.id))
    if not membership:
        db.add(TenantUser(tenant_id=tenant.id, user_id=user.id, role_id=owner_role.id))

    rss4 = db.scalar(select(Product).where(Product.tenant_id == tenant.id, Product.name == "RSS-4"))
    if not rss4:
        rss4 = Product(tenant_id=tenant.id, name="RSS-4", unit_type="kg", default_price=Decimal("185.00"))
        db.add(rss4)
        db.flush()

    if not db.scalar(select(DailyPrice).where(DailyPrice.tenant_id == tenant.id, DailyPrice.product_id == rss4.id)):
        db.add(
            DailyPrice(
                tenant_id=tenant.id,
                product_id=rss4.id,
                price_date=date(2026, 6, 11),
                price=Decimal("185.00"),
                previous_price=Decimal("182.00"),
                created_by=user.id,
            )
        )

    session = create_user_session(db, user, request)
    db.commit()
    token_response = token_for_session(user, session)
    set_auth_cookie(response, token_response.access_token)
    return token_response
