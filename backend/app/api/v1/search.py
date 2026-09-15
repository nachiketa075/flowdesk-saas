import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, get_current_user
from app.core.database import get_db
from app.core.responses import success
from app.models.user import User
from app.services.search_service import SearchService

router = APIRouter(prefix="/search", tags=["search"])


@router.get("")
def global_search(
    q: str = Query(default=""),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(get_current_user),
):
    """No single blanket permission gates this endpoint: each entity group is
    included only if the caller's role has that module's own read permission,
    checked server-side -- never inferred from what the frontend chooses to
    request or display."""
    result = SearchService(db, business_id).search(q, actor)
    return success(data=result.model_dump(mode="json"))
