import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import ConflictError, NotFoundError
from app.core.permissions import RoleName
from app.core.security import hash_password
from app.models.rbac import Role
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.user import UserCreateRequest, UserUpdateRequest
from app.services.audit_service import AuditService
from app.services.auth_service import AuthService
from app.services.mail_service import get_mail_service


class UserService:
    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id
        self.repo = UserRepository(db, business_id)
        self.audit = AuditService(db)

    def _get_role(self, name: RoleName) -> Role:
        role = self.db.execute(select(Role).where(Role.name == name.value)).scalar_one_or_none()
        if role is None:
            raise NotFoundError(f"Role {name.value} is not seeded")
        return role

    def create_user(self, data: UserCreateRequest, actor: User) -> tuple[User, str]:
        existing = self.repo.get_by_email_any_tenant(data.email)
        if existing is not None:
            raise ConflictError("A user with this email already exists")

        role = self._get_role(data.role)
        temp_password = AuthService(self.db).create_temporary_password()

        user = User(
            business_id=self.business_id,
            role_id=role.id,
            email=data.email,
            full_name=data.full_name,
            hashed_password=hash_password(temp_password),
            must_change_password=True,
        )
        self.repo.add(user)
        user.role = role

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="create_user",
            entity_type="user",
            entity_id=str(user.id),
            new_value={"email": user.email, "role": role.name},
        )
        self.db.commit()

        get_mail_service().send(
            to=user.email,
            subject=f"You've been added to {settings.APP_NAME}",
            body=f"Your temporary password is: {temp_password}\nYou will be asked to change it on first login.",
        )
        return user, temp_password

    def update_user(self, user_id: uuid.UUID, data: UserUpdateRequest, actor: User) -> User:
        user = self.repo.get(user_id)
        if user is None:
            raise NotFoundError("User not found")

        role_is_changing = data.role is not None and data.role.value != user.role.name
        if user.id == actor.id and role_is_changing:
            raise ConflictError("You cannot change your own role.")

        removes_active_owner = (
            user.is_active
            and user.role.name == RoleName.OWNER.value
            and (role_is_changing or data.is_active is False)
        )
        if removes_active_owner and self.repo.count_active_owners_for_update() <= 1:
            raise ConflictError("At least one active owner is required.")

        old_value = {"full_name": user.full_name, "role": user.role.name, "is_active": user.is_active}

        if data.full_name is not None:
            user.full_name = data.full_name
        if data.role is not None:
            user.role = self._get_role(data.role)
        if data.is_active is not None:
            user.is_active = data.is_active

        self.db.flush()
        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="update_user",
            entity_type="user",
            entity_id=str(user.id),
            old_value=old_value,
            new_value={"full_name": user.full_name, "role": user.role.name, "is_active": user.is_active},
        )
        self.db.commit()
        return user

    def delete_user(self, user_id: uuid.UUID, actor: User) -> None:
        user = self.repo.get(user_id)
        if user is None:
            raise NotFoundError("User not found")
        if user.id == actor.id:
            raise ConflictError("You cannot delete your own account")

        if (
            user.is_active
            and user.role.name == RoleName.OWNER.value
            and self.repo.count_active_owners_for_update() <= 1
        ):
            raise ConflictError("At least one active owner is required.")

        user.is_active = False
        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="deactivate_user",
            entity_type="user",
            entity_id=str(user.id),
        )
        self.db.commit()
