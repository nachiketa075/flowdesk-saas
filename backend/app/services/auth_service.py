import secrets
import string
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import AuthenticationError, ConflictError, NotFoundError
from app.core.permissions import RoleName
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    generate_secure_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.auth_tokens import PasswordResetToken, RefreshToken
from app.models.business import Business
from app.models.rbac import Role
from app.models.user import User
from app.schemas.auth import RegisterRequest
from app.services.audit_service import AuditService
from app.services.mail_service import get_mail_service


def _get_role(db: Session, name: RoleName) -> Role:
    role = db.execute(select(Role).where(Role.name == name.value)).scalar_one_or_none()
    if role is None:
        raise NotFoundError(f"Role {name.value} is not seeded. Run the role/permission seed first.")
    return role


class AuthService:
    def __init__(self, db: Session):
        self.db = db
        self.audit = AuditService(db)

    def register_business(self, data: RegisterRequest, ip_address: str | None) -> tuple[User, str]:
        existing = self.db.execute(select(User).where(User.email == data.email)).scalar_one_or_none()
        if existing is not None:
            raise ConflictError("An account with this email already exists")

        owner_role = _get_role(self.db, RoleName.OWNER)

        business = Business(name=data.business_name)
        self.db.add(business)
        self.db.flush()

        user = User(
            business_id=business.id,
            role_id=owner_role.id,
            email=data.email,
            hashed_password=hash_password(data.password),
            full_name=data.full_name,
        )
        self.db.add(user)
        self.db.flush()
        user.role = owner_role
        user.business = business

        self.audit.log(
            business_id=business.id,
            user_id=user.id,
            user_email=user.email,
            action="register",
            entity_type="business",
            entity_id=str(business.id),
            ip_address=ip_address,
        )

        refresh_token = self._issue_refresh_token(user.id)
        self.db.commit()
        return user, refresh_token

    def authenticate(self, email: str, password: str, ip_address: str | None) -> tuple[User, str]:
        user = self.db.execute(select(User).where(User.email == email)).scalar_one_or_none()
        if user is None or not verify_password(password, user.hashed_password):
            raise AuthenticationError("Invalid email or password")
        if not user.is_active:
            raise AuthenticationError("This account has been deactivated")

        user.last_login_at = datetime.now(timezone.utc)
        self.audit.log(
            business_id=user.business_id,
            user_id=user.id,
            user_email=user.email,
            action="login",
            entity_type="user",
            entity_id=str(user.id),
            ip_address=ip_address,
        )

        refresh_token = self._issue_refresh_token(user.id)
        self.db.commit()
        return user, refresh_token

    def logout(self, refresh_token: str, ip_address: str | None) -> None:
        record = self.db.execute(
            select(RefreshToken).where(RefreshToken.token_hash == hash_token(refresh_token))
        ).scalar_one_or_none()
        if record is None:
            return

        record.revoked = True
        user = self.db.get(User, record.user_id)
        if user:
            self.audit.log(
                business_id=user.business_id,
                user_id=user.id,
                user_email=user.email,
                action="logout",
                entity_type="user",
                entity_id=str(user.id),
                ip_address=ip_address,
            )
        self.db.commit()

    def refresh_access_token(self, refresh_token: str) -> tuple[User, str]:
        payload = decode_token(refresh_token)
        if not payload or payload.get("type") != "refresh":
            raise AuthenticationError("Invalid or expired refresh token")

        token_hash = hash_token(refresh_token)
        record = self.db.execute(
            select(RefreshToken).where(RefreshToken.token_hash == token_hash)
        ).scalar_one_or_none()
        if record is None or record.revoked or record.expires_at < datetime.now(timezone.utc):
            raise AuthenticationError("Invalid or expired refresh token")

        user = self.db.get(User, record.user_id)
        if user is None or not user.is_active:
            raise AuthenticationError("Invalid or expired refresh token")

        # Rotate: revoke the old token and issue a new one.
        record.revoked = True
        new_refresh_token = self._issue_refresh_token(user.id)
        self.db.commit()
        return user, new_refresh_token

    def change_password(
        self, user: User, current_password: str, new_password: str, ip_address: str | None
    ) -> None:
        if not verify_password(current_password, user.hashed_password):
            raise AuthenticationError("Current password is incorrect")

        user.hashed_password = hash_password(new_password)
        user.must_change_password = False

        # Revoke every outstanding refresh token so other sessions are logged out.
        for token in self.db.execute(
            select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked.is_(False))
        ).scalars():
            token.revoked = True

        self.audit.log(
            business_id=user.business_id,
            user_id=user.id,
            user_email=user.email,
            action="change_password",
            entity_type="user",
            entity_id=str(user.id),
            ip_address=ip_address,
        )
        self.db.commit()

    def request_password_reset(self, email: str) -> None:
        user = self.db.execute(select(User).where(User.email == email)).scalar_one_or_none()
        # Always behave the same way whether or not the email exists, to avoid
        # leaking which addresses have accounts.
        if user is None:
            return

        raw_token = generate_secure_token()
        self.db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=hash_token(raw_token),
                expires_at=datetime.now(timezone.utc)
                + timedelta(minutes=settings.PASSWORD_RESET_TOKEN_EXPIRE_MINUTES),
            )
        )
        self.db.commit()

        get_mail_service().send(
            to=user.email,
            subject=f"Reset your {settings.APP_NAME} password",
            body=f"Use this token to reset your password (valid "
            f"{settings.PASSWORD_RESET_TOKEN_EXPIRE_MINUTES} minutes): {raw_token}",
        )

    def reset_password(self, token: str, new_password: str) -> None:
        token_hash = hash_token(token)
        record = self.db.execute(
            select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
        ).scalar_one_or_none()

        if (
            record is None
            or record.used
            or record.expires_at < datetime.now(timezone.utc)
        ):
            raise AuthenticationError("Invalid or expired reset token")

        user = self.db.get(User, record.user_id)
        if user is None:
            raise AuthenticationError("Invalid or expired reset token")

        user.hashed_password = hash_password(new_password)
        record.used = True

        for rt in self.db.execute(
            select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked.is_(False))
        ).scalars():
            rt.revoked = True

        self.audit.log(
            business_id=user.business_id,
            user_id=user.id,
            user_email=user.email,
            action="reset_password",
            entity_type="user",
        )
        self.db.commit()

    def create_temporary_password(self) -> str:
        alphabet = string.ascii_letters + string.digits
        return "".join(secrets.choice(alphabet) for _ in range(12))

    def issue_access_token(self, user: User) -> str:
        return create_access_token(str(user.id), str(user.business_id), user.role.name)

    def _issue_refresh_token(self, user_id) -> str:
        token, _jti = create_refresh_token(str(user_id))
        self.db.add(
            RefreshToken(
                user_id=user_id,
                token_hash=hash_token(token),
                expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
            )
        )
        self.db.flush()
        return token
