from fastapi import APIRouter, Cookie, Depends, Request, Response
from sqlalchemy.orm import Session

from app.api.v1.deps import get_client_ip, get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import AuthenticationError
from app.core.rate_limit import limiter
from app.core.responses import success
from app.models.user import User
from app.schemas.auth import (
    AccessTokenResponse,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    UserMeResponse,
)
from app.services.auth_service import AuthService
from app.services.permission_service import get_permissions_for_role
from app.utils.cookies import clear_refresh_cookie, set_refresh_cookie

router = APIRouter(prefix="/auth", tags=["auth"])


def _access_token_payload(user: User, service: AuthService) -> dict:
    token = service.issue_access_token(user)
    return AccessTokenResponse(
        access_token=token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    ).model_dump()


def _user_me_payload(user: User) -> dict:
    return UserMeResponse(
        id=user.id,
        business_id=user.business_id,
        business_name=user.business.name,
        business_currency=user.business.currency,
        email=user.email,
        full_name=user.full_name,
        role=user.role.name,
        permissions=sorted(get_permissions_for_role(user.role.name)),
        must_change_password=user.must_change_password,
    ).model_dump(mode="json")


@router.post("/register", status_code=201)
@limiter.limit(settings.RATE_LIMIT_LOGIN)
def register(
    request: Request,
    response: Response,
    data: RegisterRequest,
    db: Session = Depends(get_db),
    ip_address: str | None = Depends(get_client_ip),
):
    service = AuthService(db)
    user, refresh_token = service.register_business(data, ip_address)
    set_refresh_cookie(response, refresh_token)
    payload = _access_token_payload(user, service)
    payload["user"] = _user_me_payload(user)
    return success(data=payload)


@router.post("/login")
@limiter.limit(settings.RATE_LIMIT_LOGIN)
def login(
    request: Request,
    response: Response,
    data: LoginRequest,
    db: Session = Depends(get_db),
    ip_address: str | None = Depends(get_client_ip),
):
    service = AuthService(db)
    user, refresh_token = service.authenticate(data.email, data.password, ip_address)
    set_refresh_cookie(response, refresh_token)
    payload = _access_token_payload(user, service)
    payload["user"] = _user_me_payload(user)
    return success(data=payload)


@router.post("/refresh")
def refresh(
    response: Response,
    db: Session = Depends(get_db),
    refresh_token: str | None = Cookie(default=None),
):
    if not refresh_token:
        raise AuthenticationError("No refresh token provided")

    service = AuthService(db)
    user, new_refresh_token = service.refresh_access_token(refresh_token)
    set_refresh_cookie(response, new_refresh_token)
    return success(data=_access_token_payload(user, service))


@router.post("/logout")
def logout(
    response: Response,
    db: Session = Depends(get_db),
    refresh_token: str | None = Cookie(default=None),
    ip_address: str | None = Depends(get_client_ip),
):
    if refresh_token:
        AuthService(db).logout(refresh_token, ip_address)
    clear_refresh_cookie(response)
    return success(data={"message": "Logged out"})


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return success(data=_user_me_payload(user))


@router.post("/change-password")
def change_password(
    data: ChangePasswordRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    ip_address: str | None = Depends(get_client_ip),
):
    service = AuthService(db)
    service.change_password(user, data.current_password, data.new_password, ip_address)
    return success(data={"message": "Password changed successfully"})


@router.post("/forgot-password")
@limiter.limit(settings.RATE_LIMIT_LOGIN)
def forgot_password(request: Request, data: ForgotPasswordRequest, db: Session = Depends(get_db)):
    AuthService(db).request_password_reset(data.email)
    return success(data={"message": "If that email exists, a reset link has been sent"})


@router.post("/reset-password")
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)):
    AuthService(db).reset_password(data.token, data.new_password)
    return success(data={"message": "Password reset successfully"})
