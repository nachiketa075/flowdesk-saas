import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.exceptions import NotFoundError
from app.core.responses import success
from app.models.payment import Payment
from app.models.user import User
from app.repositories.payment_repository import PaymentRepository
from app.schemas.common import paginate_meta
from app.schemas.payment import PaymentCreateRequest, PaymentRead, PaymentUpdateRequest
from app.services.payment_service import PaymentService

router = APIRouter(prefix="/payments", tags=["payments"])


@router.get("")
def list_payments(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    order_id: uuid.UUID | None = Query(default=None),
    customer_id: uuid.UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("payments:read")),
):
    repo = PaymentRepository(db, business_id)
    filters = []
    if order_id is not None:
        filters.append(Payment.order_id == order_id)
    if customer_id is not None:
        filters.append(Payment.customer_id == customer_id)

    items, total = repo.list(
        offset=(page - 1) * page_size, limit=page_size, order_by=Payment.paid_at.desc(), filters=filters
    )
    return success(
        data=[PaymentRead.from_model(p).model_dump(mode="json") for p in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )


@router.get("/{payment_id}")
def get_payment(
    payment_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("payments:read")),
):
    payment = PaymentRepository(db, business_id).get(payment_id)
    if payment is None:
        raise NotFoundError("Payment not found")
    return success(data=PaymentRead.from_model(payment).model_dump(mode="json"))


@router.post("", status_code=201)
def create_payment(
    data: PaymentCreateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("payments:create")),
):
    payment = PaymentService(db, business_id).record_payment(data, actor)
    return success(data=PaymentRead.from_model(payment).model_dump(mode="json"))


@router.put("/{payment_id}")
def update_payment(
    payment_id: uuid.UUID,
    data: PaymentUpdateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("payments:update")),
):
    payment = PaymentService(db, business_id).update_payment(payment_id, data, actor)
    return success(data=PaymentRead.from_model(payment).model_dump(mode="json"))
