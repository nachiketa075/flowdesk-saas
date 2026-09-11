import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.exceptions import ValidationAppError
from app.core.responses import success
from app.models.audit_log import AuditLog
from app.models.user import User
from app.repositories.audit_log_repository import AuditLogRepository
from app.schemas.audit_log import AuditLogRead
from app.schemas.common import paginate_meta

router = APIRouter(prefix="/audit-logs", tags=["audit-logs"])


@router.get("")
def list_audit_logs(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    action: str | None = Query(default=None),
    entity_type: str | None = Query(default=None),
    user_id: uuid.UUID | None = Query(default=None),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("audit_logs:read")),
):
    for name, value in (("date_from", date_from), ("date_to", date_to)):
        if value is not None and value.utcoffset() is None:
            raise ValidationAppError(f"{name} must include a timezone offset")
    if date_from is not None and date_to is not None and date_from > date_to:
        raise ValidationAppError("date_from must be before or equal to date_to")

    filters = []
    if action is not None:
        filters.append(AuditLog.action == action)
    if entity_type is not None:
        filters.append(AuditLog.entity_type == entity_type)
    if user_id is not None:
        filters.append(AuditLog.user_id == user_id)
    if date_from is not None:
        filters.append(AuditLog.created_at >= date_from)
    if date_to is not None:
        filters.append(AuditLog.created_at <= date_to)

    items, total = AuditLogRepository(db, business_id).list(
        offset=(page - 1) * page_size,
        limit=page_size,
        order_by=AuditLog.created_at.desc(),
        filters=filters,
    )
    return success(
        data=[AuditLogRead.model_validate(item).model_dump(mode="json") for item in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )
