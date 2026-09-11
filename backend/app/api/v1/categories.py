import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.responses import success
from app.models.user import User
from app.repositories.category_repository import CategoryRepository
from app.schemas.category import CategoryCreateRequest, CategoryRead, CategoryUpdateRequest
from app.schemas.common import paginate_meta
from app.services.category_service import CategoryService

router = APIRouter(prefix="/categories", tags=["categories"])


@router.get("")
def list_categories(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("categories:read")),
):
    repo = CategoryRepository(db, business_id)
    items, total = repo.list(
        offset=(page - 1) * page_size, limit=page_size, order_by=repo.model.name.asc(), search=search
    )
    return success(
        data=[CategoryRead.model_validate(c).model_dump(mode="json") for c in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )


@router.post("", status_code=201)
def create_category(
    data: CategoryCreateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("categories:create")),
):
    category = CategoryService(db, business_id).create(data, actor)
    return success(data=CategoryRead.model_validate(category).model_dump(mode="json"))


@router.put("/{category_id}")
def update_category(
    category_id: uuid.UUID,
    data: CategoryUpdateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("categories:update")),
):
    category = CategoryService(db, business_id).update(category_id, data, actor)
    return success(data=CategoryRead.model_validate(category).model_dump(mode="json"))


@router.delete("/{category_id}")
def delete_category(
    category_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("categories:delete")),
):
    CategoryService(db, business_id).delete(category_id, actor)
    return success(data={"message": "Category deleted"})
