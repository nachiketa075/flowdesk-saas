import uuid
from datetime import datetime, timezone

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.models.notification import Notification, NotificationType
from app.repositories.notification_repository import NotificationRepository


class NotificationService:
    """Write path (`create`) is called from other services at the point an event
    happens (never from routers directly), same pattern as AuditService. The
    read/mark-read path backs the `/api/notifications` endpoints directly."""

    def __init__(self, db: Session):
        self.db = db

    def create(
        self,
        *,
        business_id: uuid.UUID,
        type: NotificationType,
        title: str,
        message: str,
        user_id: uuid.UUID | None = None,
        entity_type: str | None = None,
        entity_id: str | None = None,
    ) -> Notification:
        notification = Notification(
            business_id=business_id,
            user_id=user_id,
            type=type,
            title=title,
            message=message,
            entity_type=entity_type,
            entity_id=entity_id,
        )
        self.db.add(notification)
        self.db.flush()
        return notification

    def list_for_user(
        self,
        *,
        business_id: uuid.UUID,
        user_id: uuid.UUID,
        offset: int = 0,
        limit: int = 20,
        unread_only: bool = False,
    ) -> tuple[list[Notification], int]:
        repo = NotificationRepository(self.db, business_id)
        filters = [repo.visible_to(user_id)]
        if unread_only:
            filters.append(Notification.is_read.is_(False))
        return repo.list(
            offset=offset, limit=limit, order_by=Notification.created_at.desc(), filters=filters
        )

    def unread_count(self, *, business_id: uuid.UUID, user_id: uuid.UUID) -> int:
        repo = NotificationRepository(self.db, business_id)
        query = repo._base_query().where(repo.visible_to(user_id), Notification.is_read.is_(False))
        return self.db.execute(select(func.count()).select_from(query.with_only_columns(Notification.id).subquery())).scalar_one()

    def mark_read(self, *, business_id: uuid.UUID, user_id: uuid.UUID, notification_id: uuid.UUID) -> Notification:
        repo = NotificationRepository(self.db, business_id)
        notification = repo.get(notification_id)
        if notification is None or (notification.user_id is not None and notification.user_id != user_id):
            raise NotFoundError("Notification not found")

        if not notification.is_read:
            notification.is_read = True
            notification.read_at = datetime.now(timezone.utc)
            self.db.flush()
        self.db.commit()
        return notification

    def mark_all_read(self, *, business_id: uuid.UUID, user_id: uuid.UUID) -> int:
        repo = NotificationRepository(self.db, business_id)
        now = datetime.now(timezone.utc)
        result = self.db.execute(
            update(Notification)
            .where(
                Notification.business_id == business_id,
                repo.visible_to(user_id),
                Notification.is_read.is_(False),
            )
            .values(is_read=True, read_at=now)
        )
        self.db.commit()
        return result.rowcount or 0
