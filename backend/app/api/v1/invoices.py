import uuid
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.responses import success
from app.models.invoice import Invoice, InvoiceStatus
from app.models.user import User
from app.repositories.invoice_repository import InvoiceRepository
from app.schemas.common import paginate_meta
from app.schemas.invoice import (
    InvoiceCreateRequest,
    InvoiceGenerateRequest,
    InvoiceRead,
    InvoiceSummary,
    InvoiceUpdateRequest,
)
from app.services.invoice_service import InvoiceService


router = APIRouter(prefix="/invoices", tags=["invoices"])


@router.get("")
def list_invoices(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    search: str | None = Query(default=None),
    status: InvoiceStatus | None = Query(default=None),
    customer_id: uuid.UUID | None = Query(default=None),
    order_id: uuid.UUID | None = Query(default=None),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    sort_by: Literal["invoice_date", "due_date", "total", "created_at"] = Query(default="created_at"),
    sort_order: Literal["asc", "desc"] = Query(default="desc"),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("invoices:read")),
):
    filters = []
    if status == InvoiceStatus.OVERDUE:
        filters.append(
            or_(
                Invoice.status == InvoiceStatus.OVERDUE,
                and_(
                    Invoice.status.in_([InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID]),
                    Invoice.due_date < date.today(),
                ),
            )
        )
    elif status in {InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID}:
        filters.append(and_(Invoice.status == status, Invoice.due_date >= date.today()))
    elif status is not None:
        filters.append(Invoice.status == status)
    if customer_id is not None:
        filters.append(Invoice.customer_id == customer_id)
    if order_id is not None:
        filters.append(Invoice.order_id == order_id)
    if date_from is not None:
        filters.append(Invoice.invoice_date >= date_from)
    if date_to is not None:
        filters.append(Invoice.invoice_date <= date_to)

    sort_column = getattr(Invoice, sort_by)
    order_by = sort_column.asc() if sort_order == "asc" else sort_column.desc()
    items, total = InvoiceRepository(db, business_id).list(
        offset=(page - 1) * page_size,
        limit=page_size,
        order_by=order_by,
        filters=filters,
        search=search,
    )
    return success(
        data=[InvoiceSummary.from_model(invoice).model_dump(mode="json") for invoice in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )


@router.post("", status_code=201)
def create_invoice(
    data: InvoiceCreateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("invoices:create")),
):
    invoice = InvoiceService(db, business_id).create_from_order(data, actor)
    return success(data=InvoiceRead.from_model(invoice).model_dump(mode="json"))


@router.post("/from-order/{order_id}", status_code=201)
def generate_invoice_from_order(
    order_id: uuid.UUID,
    data: InvoiceGenerateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("invoices:create")),
):
    invoice = InvoiceService(db, business_id).create_from_order(data.to_create(order_id), actor)
    return success(data=InvoiceRead.from_model(invoice).model_dump(mode="json"))


@router.get("/{invoice_id}/pdf")
def download_invoice_pdf(
    invoice_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("invoices:read")),
):
    filename, content = InvoiceService(db, business_id).render_pdf(invoice_id)
    return Response(
        content=content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/{invoice_id}/send-email")
def send_invoice_email(
    invoice_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("invoices:issue")),
):
    invoice = InvoiceService(db, business_id).send_invoice_email(invoice_id, actor)
    return success(data=InvoiceRead.from_model(invoice).model_dump(mode="json"))


@router.get("/{invoice_id}")
def get_invoice(
    invoice_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("invoices:read")),
):
    invoice = InvoiceService(db, business_id).get_invoice(invoice_id)
    return success(data=InvoiceRead.from_model(invoice).model_dump(mode="json"))


@router.put("/{invoice_id}")
def update_invoice(
    invoice_id: uuid.UUID,
    data: InvoiceUpdateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("invoices:update")),
):
    invoice = InvoiceService(db, business_id).update_invoice(invoice_id, data, actor)
    return success(data=InvoiceRead.from_model(invoice).model_dump(mode="json"))


@router.post("/{invoice_id}/issue")
def issue_invoice(
    invoice_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("invoices:issue")),
):
    invoice = InvoiceService(db, business_id).issue_invoice(invoice_id, actor)
    return success(data=InvoiceRead.from_model(invoice).model_dump(mode="json"))


@router.post("/{invoice_id}/cancel")
def cancel_invoice(
    invoice_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("invoices:cancel")),
):
    invoice = InvoiceService(db, business_id).cancel_invoice(invoice_id, actor)
    return success(data=InvoiceRead.from_model(invoice).model_dump(mode="json"))
