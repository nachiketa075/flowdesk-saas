import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.responses import success
from app.models.user import User
from app.schemas.common import paginate_meta
from app.schemas.notification import NotificationRead, UnreadCountResponse
from app.services.notification_service import NotificationService

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("")
def list_notifications(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    unread_only: bool = Query(default=False),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    user: User = Depends(require_permission("notifications:read")),
):
    items, total = NotificationService(db).list_for_user(
        business_id=business_id,
        user_id=user.id,
        offset=(page - 1) * page_size,
        limit=page_size,
        unread_only=unread_only,
    )
    return success(
        data=[NotificationRead.model_validate(n).model_dump(mode="json") for n in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )


@router.get("/unread-count")
def unread_count(
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    user: User = Depends(require_permission("notifications:read")),
):
    count = NotificationService(db).unread_count(business_id=business_id, user_id=user.id)
    return success(data=UnreadCountResponse(unread_count=count).model_dump())


@router.post("/{notification_id}/read")
def mark_read(
    notification_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    user: User = Depends(require_permission("notifications:read")),
):
    notification = NotificationService(db).mark_read(
        business_id=business_id, user_id=user.id, notification_id=notification_id
    )
    return success(data=NotificationRead.model_validate(notification).model_dump(mode="json"))


@router.post("/read-all")
def mark_all_read(
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    user: User = Depends(require_permission("notifications:read")),
):
    updated = NotificationService(db).mark_all_read(business_id=business_id, user_id=user.id)
    return success(data={"updated": updated})
