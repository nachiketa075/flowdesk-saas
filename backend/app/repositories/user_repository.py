from sqlalchemy import select
from sqlalchemy.orm import joinedload

from app.models.user import User
from app.repositories.base import TenantScopedRepository


class UserRepository(TenantScopedRepository[User]):
    model = User

    def _base_query(self):
        return super()._base_query().options(joinedload(User.role))

    def get_by_email_any_tenant(self, email: str) -> User | None:
        return self.db.execute(select(User).where(User.email == email)).scalar_one_or_none()
