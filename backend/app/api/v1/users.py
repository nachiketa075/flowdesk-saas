import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, get_current_user, require_permission
from app.core.database import get_db
from app.core.responses import success
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.common import paginate_meta
from app.schemas.user import UserCreatedResponse, UserCreateRequest, UserRead, UserUpdateRequest
from app.services.user_service import UserService

router = APIRouter(prefix="/users", tags=["users"])


@router.get("")
def list_users(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("users:read")),
):
    repo = UserRepository(db, business_id)
    items, total = repo.list(offset=(page - 1) * page_size, limit=page_size, order_by=repo.model.created_at.desc())
    return success(
        data=[UserRead.model_validate(u).model_dump(mode="json") for u in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )


@router.post("", status_code=201)
def create_user(
    data: UserCreateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("users:create")),
):
    user, temp_password = UserService(db, business_id).create_user(data, actor)
    response = UserCreatedResponse(
        **UserRead.model_validate(user).model_dump(), temporary_password=temp_password
    )
    return success(data=response.model_dump(mode="json"))


@router.put("/{user_id}")
def update_user(
    user_id: uuid.UUID,
    data: UserUpdateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("users:update")),
):
    user = UserService(db, business_id).update_user(user_id, data, actor)
    return success(data=UserRead.model_validate(user).model_dump(mode="json"))


@router.delete("/{user_id}")
def delete_user(
    user_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("users:delete")),
):
    UserService(db, business_id).delete_user(user_id, actor)
    return success(data={"message": "User deactivated"})


@router.get("/me")
def get_me(user: User = Depends(get_current_user)):
    return success(data=UserRead.model_validate(user).model_dump(mode="json"))
