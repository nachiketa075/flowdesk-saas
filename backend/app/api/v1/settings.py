import re
import uuid

from fastapi import APIRouter, Depends, Path
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.exceptions import ValidationAppError
from app.core.responses import success
from app.models.user import User
from app.schemas.business import BusinessSettingsRead, BusinessSettingsUpdateRequest, PincodeLookupResponse, PincodeMatchRead
from app.services.business_settings_service import BusinessSettingsService
from app.services.pincode_lookup_service import lookup_pincode

router = APIRouter(prefix="/settings", tags=["settings"])

_PIN_CODE_RE = re.compile(r"^[1-9][0-9]{5}$")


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


@router.get("/pincode/{code}")
def get_pincode(
    code: str = Path(...),
    _: User = Depends(require_permission("settings:read")),
):
    """India-wide PIN code lookup, proxied server-side to avoid exposing the
    upstream directly from the browser and to keep it swappable in one place."""
    if not _PIN_CODE_RE.match(code):
        raise ValidationAppError("postal_code must be a 6-digit Indian PIN code (cannot start with 0)")
    result = lookup_pincode(code)
    matches = [
        PincodeMatchRead(post_office=m.post_office, city=m.city, state=m.state, country=m.country, postal_code=m.postal_code)
        for m in result.matches
    ]
    return success(data=PincodeLookupResponse(available=result.available, matches=matches).model_dump(mode="json"))
