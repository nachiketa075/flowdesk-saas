import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, get_current_user, require_permission
from app.core.database import get_db
from app.core.responses import success
from app.models.user import User
from app.schemas.dashboard import DashboardSummary
from app.services.dashboard_service import DashboardService

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary")
def get_dashboard_summary(
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(get_current_user),
    _: User = Depends(require_permission("dashboard:read")),
):
    summary = DashboardService(db, business_id).summary(actor)
    return success(data=DashboardSummary.model_validate(summary).model_dump(mode="json"))
