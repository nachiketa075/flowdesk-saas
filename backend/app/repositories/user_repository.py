from sqlalchemy import func, select
from sqlalchemy.orm import joinedload

from app.core.permissions import RoleName
from app.models.business import Business
from app.models.rbac import Role
from app.models.user import User
from app.repositories.base import TenantScopedRepository


class UserRepository(TenantScopedRepository[User]):
    model = User

    def _base_query(self):
        return super()._base_query().options(joinedload(User.role))

    def get_by_email_any_tenant(self, email: str) -> User | None:
        return self.db.execute(select(User).where(User.email == email)).scalar_one_or_none()

    def count_active_owners_for_update(self) -> int:
        """Serialize owner-removal checks per tenant, then count active owners."""
        self.db.execute(
            select(Business.id).where(Business.id == self.business_id).with_for_update()
        ).scalar_one()
        return self.db.execute(
            select(func.count(User.id))
            .join(Role, Role.id == User.role_id)
            .where(
                User.business_id == self.business_id,
                User.is_active.is_(True),
                Role.name == RoleName.OWNER.value,
            )
        ).scalar_one()
