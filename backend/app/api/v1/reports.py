import uuid
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.responses import success
from app.models.order import OrderStatus
from app.models.invoice import InvoiceStatus
from app.models.payment import PaymentMethod, PaymentRecordStatus
from app.models.user import User
from app.schemas.common import paginate_meta
from app.schemas.report import ReportFilters, ReportGroup, ReportName
from app.services.report_service import ReportService
from app.utils.date_ranges import DateRangePreset


router = APIRouter(prefix="/reports", tags=["reports"])


def report_filters(
    preset: DateRangePreset = Query(default=DateRangePreset.LAST_30_DAYS),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    group: ReportGroup = Query(default=ReportGroup.DAILY),
    order_status: OrderStatus | None = Query(default=None),
    customer_id: uuid.UUID | None = Query(default=None),
    product_id: uuid.UUID | None = Query(default=None),
    category_id: uuid.UUID | None = Query(default=None),
    supplier_id: uuid.UUID | None = Query(default=None),
    payment_status: PaymentRecordStatus | None = Query(default=None),
    payment_method: PaymentMethod | None = Query(default=None),
    invoice_status: InvoiceStatus | None = Query(default=None),
) -> ReportFilters:
    return ReportFilters(
        preset=preset, start_date=start_date, end_date=end_date, group=group,
        order_status=order_status, customer_id=customer_id, product_id=product_id,
        category_id=category_id, payment_status=payment_status, payment_method=payment_method,
        supplier_id=supplier_id,
        invoice_status=invoice_status,
    )


def payload(service: ReportService, data: dict, *, page: int | None = None, page_size: int | None = None, total: int | None = None):
    meta = service.metadata()
    if page is not None and page_size is not None and total is not None:
        meta["pagination"] = paginate_meta(page, page_size, total).model_dump()
    return success(data=service.serialize(data), meta=meta)


@router.get("/overview")
def overview(
    filters: ReportFilters = Depends(report_filters), db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("reports:read")),
):
    service = ReportService(db, business_id, filters)
    return payload(service, service.overview_payload(filters))


@router.get("/sales")
def sales(
    page: int = Query(default=1, ge=1), page_size: int = Query(default=20, ge=1, le=100),
    filters: ReportFilters = Depends(report_filters), db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("reports:read")),
):
    service = ReportService(db, business_id, filters)
    result = service.repo.sales(filters, offset=(page - 1) * page_size, limit=page_size, include_items=True)
    total = result.pop("total")
    return payload(service, result, page=page, page_size=page_size, total=total)


@router.get("/revenue")
def revenue(
    filters: ReportFilters = Depends(report_filters), db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("reports:read")),
):
    service = ReportService(db, business_id, filters)
    return payload(service, service.repo.revenue(filters))


@router.get("/products")
def products(
    page: int = Query(default=1, ge=1), page_size: int = Query(default=20, ge=1, le=100),
    sort_by: Literal["units_sold", "revenue", "order_count"] = Query(default="revenue"),
    sort_order: Literal["asc", "desc"] = Query(default="desc"),
    filters: ReportFilters = Depends(report_filters), db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("reports:read")),
):
    service = ReportService(db, business_id, filters)
    items, total = service.repo.product_performance(filters, offset=(page - 1) * page_size, limit=page_size, sort_by=sort_by, sort_order=sort_order)
    return payload(service, {"items": items}, page=page, page_size=page_size, total=total)


@router.get("/inventory")
def inventory(
    page: int = Query(default=1, ge=1), page_size: int = Query(default=20, ge=1, le=100),
    filters: ReportFilters = Depends(report_filters), db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("reports:read")),
):
    service = ReportService(db, business_id, filters)
    result = service.repo.inventory(filters, offset=(page - 1) * page_size, limit=page_size)
    total = result.pop("total")
    return payload(service, result, page=page, page_size=page_size, total=total)


@router.get("/customers")
def customers(
    page: int = Query(default=1, ge=1), page_size: int = Query(default=20, ge=1, le=100),
    sort_by: Literal["value", "frequency", "outstanding"] = Query(default="value"),
    sort_order: Literal["asc", "desc"] = Query(default="desc"),
    filters: ReportFilters = Depends(report_filters), db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("reports:read")),
):
    service = ReportService(db, business_id, filters)
    items, total = service.repo.customers(filters, offset=(page - 1) * page_size, limit=page_size, sort_by=sort_by, sort_order=sort_order)
    return payload(service, {"items": items}, page=page, page_size=page_size, total=total)


@router.get("/payments")
def payments(
    page: int = Query(default=1, ge=1), page_size: int = Query(default=20, ge=1, le=100),
    filters: ReportFilters = Depends(report_filters), db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("reports:read")),
):
    service = ReportService(db, business_id, filters)
    result = service.repo.payments(filters, offset=(page - 1) * page_size, limit=page_size)
    total = result.pop("total")
    return payload(service, result, page=page, page_size=page_size, total=total)


@router.get("/invoices")
def invoices(
    page: int = Query(default=1, ge=1), page_size: int = Query(default=20, ge=1, le=100),
    filters: ReportFilters = Depends(report_filters), db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("reports:read")),
):
    service = ReportService(db, business_id, filters)
    result = service.repo.invoices(filters, offset=(page - 1) * page_size, limit=page_size)
    total = result.pop("total")
    return payload(service, result, page=page, page_size=page_size, total=total)


@router.get("/export/{report}")
def export_report(
    report: ReportName, filters: ReportFilters = Depends(report_filters), db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("reports:export")),
):
    service = ReportService(db, business_id, filters)
    filename, content = service.export_csv(report)
    return Response(
        content=content.encode("utf-8-sig"), media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
