import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.responses import success
from app.models.user import User
from app.schemas.business import BusinessSettingsRead, BusinessSettingsUpdateRequest
from app.services.business_settings_service import BusinessSettingsService

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("")
def get_settings(
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("settings:read")),
):
    business = BusinessSettingsService(db, business_id).get()
    return success(data=BusinessSettingsRead.model_validate(business).model_dump(mode="json"))


@router.patch("")
def update_settings(
    data: BusinessSettingsUpdateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("settings:update")),
):
    business = BusinessSettingsService(db, business_id).update(data, actor)
    return success(data=BusinessSettingsRead.model_validate(business).model_dump(mode="json"))
