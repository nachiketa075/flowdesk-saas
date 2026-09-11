import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.responses import success
from app.models.inventory_transaction import InventoryTransaction
from app.models.user import User
from app.schemas.common import paginate_meta
from app.schemas.inventory import InventoryAdjustmentRequest, InventoryTransactionRead
from app.services.inventory_service import InventoryService

router = APIRouter(prefix="/inventory", tags=["inventory"])


@router.get("")
def list_inventory_transactions(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    product_id: uuid.UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("inventory:read")),
):
    service = InventoryService(db, business_id)
    filters = [InventoryTransaction.product_id == product_id] if product_id else None
    items, total = service.list_all(offset=(page - 1) * page_size, limit=page_size, filters=filters)
    return success(
        data=[InventoryTransactionRead.from_model(t).model_dump(mode="json") for t in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )


@router.get("/products/{product_id}/transactions")
def list_product_transactions(
    product_id: uuid.UUID,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("inventory:read")),
):
    service = InventoryService(db, business_id)
    items, total = service.list_for_product(product_id, offset=(page - 1) * page_size, limit=page_size)
    return success(
        data=[InventoryTransactionRead.from_model(t).model_dump(mode="json") for t in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )


@router.post("", status_code=201)
def adjust_inventory(
    data: InventoryAdjustmentRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("inventory:create")),
):
    transaction = InventoryService(db, business_id).adjust_stock(
        product_id=data.product_id,
        type=data.type,
        quantity_delta=data.quantity_delta,
        note=data.note,
        actor=actor,
    )
    db.refresh(transaction, attribute_names=["product"])
    return success(data=InventoryTransactionRead.from_model(transaction).model_dump(mode="json"))
