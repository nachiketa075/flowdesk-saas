import uuid

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.responses import success
from app.models.quotation import Quotation, QuotationStatus
from app.models.user import User
from app.repositories.quotation_repository import QuotationRepository
from app.schemas.common import paginate_meta
from app.schemas.order import OrderRead
from app.schemas.quotation import (
    QuotationCreateRequest,
    QuotationRead,
    QuotationStatusUpdateRequest,
    QuotationSummary,
    QuotationUpdateRequest,
)
from app.services.quotation_service import QuotationService

router = APIRouter(prefix="/quotations", tags=["quotations"])


@router.get("")
def list_quotations(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    search: str | None = Query(default=None),
    status: QuotationStatus | None = Query(default=None),
    customer_id: uuid.UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("quotations:read")),
):
    repo = QuotationRepository(db, business_id)
    filters = []
    if status is not None:
        filters.append(Quotation.status == status)
    if customer_id is not None:
        filters.append(Quotation.customer_id == customer_id)

    items, total = repo.list(
        offset=(page - 1) * page_size,
        limit=page_size,
        order_by=Quotation.created_at.desc(),
        filters=filters,
        search=search,
    )
    return success(
        data=[QuotationSummary.from_model(q).model_dump(mode="json") for q in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )


@router.get("/{quotation_id}")
def get_quotation(
    quotation_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("quotations:read")),
):
    quotation = QuotationService(db, business_id).get_quotation(quotation_id)
    return success(data=QuotationRead.from_model(quotation).model_dump(mode="json"))


@router.post("", status_code=201)
def create_quotation(
    data: QuotationCreateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("quotations:create")),
):
    quotation = QuotationService(db, business_id).create_quotation(data, actor)
    return success(data=QuotationRead.from_model(quotation).model_dump(mode="json"))


@router.patch("/{quotation_id}")
def update_quotation(
    quotation_id: uuid.UUID,
    data: QuotationUpdateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("quotations:update")),
):
    quotation = QuotationService(db, business_id).update_quotation(quotation_id, data, actor)
    return success(data=QuotationRead.from_model(quotation).model_dump(mode="json"))


@router.post("/{quotation_id}/status")
def update_quotation_status(
    quotation_id: uuid.UUID,
    data: QuotationStatusUpdateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("quotations:update")),
):
    quotation = QuotationService(db, business_id).update_status(quotation_id, data.status, actor)
    return success(data=QuotationRead.from_model(quotation).model_dump(mode="json"))


@router.get("/{quotation_id}/pdf")
def download_quotation_pdf(
    quotation_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("quotations:read")),
):
    filename, content = QuotationService(db, business_id).render_pdf(quotation_id)
    return Response(
        content=content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/{quotation_id}/convert-to-order", status_code=201)
def convert_quotation_to_order(
    quotation_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("quotations:convert")),
):
    order = QuotationService(db, business_id).convert_to_order(quotation_id, actor)
    return success(data=OrderRead.from_model(order).model_dump(mode="json"))
