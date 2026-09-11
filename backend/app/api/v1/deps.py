import uuid

from fastapi import Depends, Header, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.exceptions import AuthenticationError, PermissionDeniedError
from app.core.security import TokenType, decode_token
from app.models.user import User
from app.services.permission_service import role_has_permission

_bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None:
        raise AuthenticationError("Not authenticated")

    payload = decode_token(credentials.credentials)
    if not payload or payload.get("type") != TokenType.ACCESS.value:
        raise AuthenticationError("Invalid or expired access token")

    user = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.business))
        .filter(User.id == uuid.UUID(payload["sub"]))
        .one_or_none()
    )
    if user is None or not user.is_active:
        raise AuthenticationError("Invalid or expired access token")

    return user


def get_current_business_id(user: User = Depends(get_current_user)) -> uuid.UUID:
    return user.business_id


def require_permission(permission_code: str):
    """Usage: `Depends(require_permission("customers:create"))`.

    Enforced server-side regardless of what the frontend hides/shows.
    """

    def dependency(user: User = Depends(get_current_user)) -> User:
        if not role_has_permission(user.role.name, permission_code):
            raise PermissionDeniedError(
                f"Your role ({user.role.name}) does not have permission to perform this action"
            )
        return user

    return dependency


def get_client_ip(request: Request, x_forwarded_for: str | None = Header(default=None)) -> str | None:
    if x_forwarded_for:
        return x_forwarded_for.split(",")[0].strip()
    return request.client.host if request.client else None
