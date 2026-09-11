import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.exceptions import NotFoundError
from app.core.responses import success
from app.models.user import User
from app.repositories.supplier_repository import SupplierRepository
from app.schemas.common import paginate_meta
from app.schemas.supplier import SupplierCreateRequest, SupplierRead, SupplierUpdateRequest
from app.services.supplier_service import SupplierService

router = APIRouter(prefix="/suppliers", tags=["suppliers"])


@router.get("")
def list_suppliers(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("suppliers:read")),
):
    repo = SupplierRepository(db, business_id)
    items, total = repo.list(
        offset=(page - 1) * page_size, limit=page_size, order_by=repo.model.name.asc(), search=search
    )
    return success(
        data=[SupplierRead.model_validate(s).model_dump(mode="json") for s in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )


@router.get("/{supplier_id}")
def get_supplier(
    supplier_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("suppliers:read")),
):
    supplier = SupplierRepository(db, business_id).get(supplier_id)
    if supplier is None:
        raise NotFoundError("Supplier not found")
    return success(data=SupplierRead.model_validate(supplier).model_dump(mode="json"))


@router.post("", status_code=201)
def create_supplier(
    data: SupplierCreateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("suppliers:create")),
):
    supplier = SupplierService(db, business_id).create(data, actor)
    return success(data=SupplierRead.model_validate(supplier).model_dump(mode="json"))


@router.put("/{supplier_id}")
def update_supplier(
    supplier_id: uuid.UUID,
    data: SupplierUpdateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("suppliers:update")),
):
    supplier = SupplierService(db, business_id).update(supplier_id, data, actor)
    return success(data=SupplierRead.model_validate(supplier).model_dump(mode="json"))


@router.delete("/{supplier_id}")
def delete_supplier(
    supplier_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("suppliers:delete")),
):
    SupplierService(db, business_id).delete(supplier_id, actor)
    return success(data={"message": "Supplier deleted"})
