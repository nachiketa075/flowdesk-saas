import uuid

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.responses import success
from app.models.purchase_order import PurchaseOrder, PurchaseOrderStatus
from app.models.user import User
from app.repositories.purchase_order_repository import PurchaseOrderRepository
from app.schemas.common import paginate_meta
from app.schemas.purchase_order import (
    PurchaseOrderCreateRequest,
    PurchaseOrderRead,
    PurchaseOrderSummary,
    PurchaseOrderUpdateRequest,
    ReceiveGoodsRequest,
)
from app.services.purchase_order_service import PurchaseOrderService

router = APIRouter(prefix="/purchase-orders", tags=["purchase-orders"])


@router.get("")
def list_purchase_orders(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    search: str | None = Query(default=None),
    status: PurchaseOrderStatus | None = Query(default=None),
    supplier_id: uuid.UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("purchase_orders:read")),
):
    repo = PurchaseOrderRepository(db, business_id)
    filters = []
    if status is not None:
        filters.append(PurchaseOrder.status == status)
    if supplier_id is not None:
        filters.append(PurchaseOrder.supplier_id == supplier_id)

    items, total = repo.list(
        offset=(page - 1) * page_size,
        limit=page_size,
        order_by=PurchaseOrder.created_at.desc(),
        filters=filters,
        search=search,
    )
    return success(
        data=[PurchaseOrderSummary.from_model(po).model_dump(mode="json") for po in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )


@router.get("/{purchase_order_id}")
def get_purchase_order(
    purchase_order_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("purchase_orders:read")),
):
    po = PurchaseOrderService(db, business_id).get_purchase_order(purchase_order_id)
    return success(data=PurchaseOrderRead.from_model(po).model_dump(mode="json"))


@router.post("", status_code=201)
def create_purchase_order(
    data: PurchaseOrderCreateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("purchase_orders:create")),
):
    po = PurchaseOrderService(db, business_id).create_purchase_order(data, actor)
    return success(data=PurchaseOrderRead.from_model(po).model_dump(mode="json"))


@router.patch("/{purchase_order_id}")
def update_purchase_order(
    purchase_order_id: uuid.UUID,
    data: PurchaseOrderUpdateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("purchase_orders:update")),
):
    po = PurchaseOrderService(db, business_id).update_purchase_order(purchase_order_id, data, actor)
    return success(data=PurchaseOrderRead.from_model(po).model_dump(mode="json"))


@router.get("/{purchase_order_id}/pdf")
def download_purchase_order_pdf(
    purchase_order_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("purchase_orders:read")),
):
    filename, content = PurchaseOrderService(db, business_id).render_pdf(purchase_order_id)
    return Response(
        content=content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/{purchase_order_id}/order")
def mark_purchase_order_ordered(
    purchase_order_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("purchase_orders:update")),
):
    po = PurchaseOrderService(db, business_id).mark_ordered(purchase_order_id, actor)
    return success(data=PurchaseOrderRead.from_model(po).model_dump(mode="json"))


@router.post("/{purchase_order_id}/receive")
def receive_purchase_order_goods(
    purchase_order_id: uuid.UUID,
    data: ReceiveGoodsRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("purchase_orders:receive")),
):
    po = PurchaseOrderService(db, business_id).receive_goods(purchase_order_id, data, actor)
    return success(data=PurchaseOrderRead.from_model(po).model_dump(mode="json"))


@router.post("/{purchase_order_id}/cancel")
def cancel_purchase_order(
    purchase_order_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("purchase_orders:cancel")),
):
    po = PurchaseOrderService(db, business_id).cancel(purchase_order_id, actor)
    return success(data=PurchaseOrderRead.from_model(po).model_dump(mode="json"))
