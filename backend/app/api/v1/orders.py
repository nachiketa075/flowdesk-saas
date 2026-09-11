import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.responses import success
from app.models.order import Order, OrderStatus
from app.models.user import User
from app.repositories.order_repository import OrderRepository
from app.repositories.payment_repository import PaymentRepository
from app.schemas.common import paginate_meta
from app.schemas.order import (
    OrderCreateRequest,
    OrderRead,
    OrderStatusUpdateRequest,
    OrderSummary,
    OrderUpdateRequest,
)
from app.services.order_service import OrderService

router = APIRouter(prefix="/orders", tags=["orders"])


def _order_read(db: Session, business_id: uuid.UUID, order: Order) -> OrderRead:
    amount_paid = PaymentRepository(db, business_id).get_amount_paid(order.id)
    return OrderRead.from_model(order, amount_paid=amount_paid)


@router.get("")
def list_orders(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    search: str | None = Query(default=None),
    status: OrderStatus | None = Query(default=None),
    customer_id: uuid.UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("orders:read")),
):
    repo = OrderRepository(db, business_id)
    filters = []
    if status is not None:
        filters.append(Order.status == status)
    if customer_id is not None:
        filters.append(Order.customer_id == customer_id)

    items, total = repo.list(
        offset=(page - 1) * page_size,
        limit=page_size,
        order_by=Order.created_at.desc(),
        filters=filters,
        search=search,
    )
    return success(
        data=[OrderSummary.from_model(o).model_dump(mode="json") for o in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )


@router.get("/{order_id}")
def get_order(
    order_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("orders:read")),
):
    order = OrderService(db, business_id).get_order(order_id)
    return success(data=_order_read(db, business_id, order).model_dump(mode="json"))


@router.post("", status_code=201)
def create_order(
    data: OrderCreateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("orders:create")),
):
    order = OrderService(db, business_id).create_order(data, actor)
    return success(data=_order_read(db, business_id, order).model_dump(mode="json"))


@router.put("/{order_id}")
def update_order(
    order_id: uuid.UUID,
    data: OrderUpdateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("orders:update")),
):
    order = OrderService(db, business_id).update_order(order_id, data, actor)
    return success(data=_order_read(db, business_id, order).model_dump(mode="json"))


@router.post("/{order_id}/confirm")
def confirm_order(
    order_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("orders:update_status")),
):
    order = OrderService(db, business_id).confirm_order(order_id, actor)
    return success(data=_order_read(db, business_id, order).model_dump(mode="json"))


@router.patch("/{order_id}/status")
def update_order_status(
    order_id: uuid.UUID,
    data: OrderStatusUpdateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("orders:update_status")),
):
    order = OrderService(db, business_id).update_status(order_id, data.status, actor)
    return success(data=_order_read(db, business_id, order).model_dump(mode="json"))
