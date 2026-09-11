import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.exceptions import NotFoundError
from app.core.responses import success
from app.models.user import User
from app.repositories.customer_repository import CustomerRepository
from app.schemas.common import paginate_meta
from app.schemas.customer import CustomerCreateRequest, CustomerRead, CustomerUpdateRequest
from app.services.customer_service import CustomerService

router = APIRouter(prefix="/customers", tags=["customers"])


@router.get("")
def list_customers(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    search: str | None = Query(default=None),
    sort_by: str = Query(default="created_at", pattern="^(name|created_at|company)$"),
    sort_dir: str = Query(default="desc", pattern="^(asc|desc)$"),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("customers:read")),
):
    repo = CustomerRepository(db, business_id)
    column = getattr(repo.model, sort_by)
    order_by = column.asc() if sort_dir == "asc" else column.desc()

    items, total = repo.list(offset=(page - 1) * page_size, limit=page_size, order_by=order_by, search=search)
    return success(
        data=[CustomerRead.model_validate(c).model_dump(mode="json") for c in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )


@router.get("/{customer_id}")
def get_customer(
    customer_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("customers:read")),
):
    customer = CustomerRepository(db, business_id).get(customer_id)
    if customer is None:
        raise NotFoundError("Customer not found")
    return success(data=CustomerRead.model_validate(customer).model_dump(mode="json"))


@router.post("", status_code=201)
def create_customer(
    data: CustomerCreateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("customers:create")),
):
    customer = CustomerService(db, business_id).create(data, actor)
    return success(data=CustomerRead.model_validate(customer).model_dump(mode="json"))


@router.put("/{customer_id}")
def update_customer(
    customer_id: uuid.UUID,
    data: CustomerUpdateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("customers:update")),
):
    customer = CustomerService(db, business_id).update(customer_id, data, actor)
    return success(data=CustomerRead.model_validate(customer).model_dump(mode="json"))


@router.delete("/{customer_id}")
def delete_customer(
    customer_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("customers:delete")),
):
    CustomerService(db, business_id).delete(customer_id, actor)
    return success(data={"message": "Customer deleted"})
