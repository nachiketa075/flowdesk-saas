import uuid

from sqlalchemy import or_

from app.models.notification import Notification
from app.repositories.base import TenantScopedRepository


class NotificationRepository(TenantScopedRepository[Notification]):
    model = Notification

    def visible_to(self, user_id: uuid.UUID):
        """Business-wide notifications (`user_id` null) plus ones targeted at
        this specific user."""
        return or_(self.model.user_id.is_(None), self.model.user_id == user_id)
