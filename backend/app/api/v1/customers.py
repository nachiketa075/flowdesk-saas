import uuid

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.exceptions import NotFoundError
from app.core.responses import success
from app.models.business import Business
from app.models.order import Order
from app.models.user import User
from app.repositories.customer_repository import CustomerRepository
from app.repositories.order_repository import OrderRepository
from app.schemas.common import paginate_meta
from app.schemas.customer import CustomerCreateRequest, CustomerFinancialSummary, CustomerRead, CustomerUpdateRequest
from app.schemas.customer_statement import (
    CustomerStatementBusiness, CustomerStatementCustomer, CustomerStatementRow, CustomerStatementSummary,
)
from app.schemas.order import OrderSummary
from app.services.customer_service import CustomerService
from app.services.customer_statement_service import CustomerStatementService

router = APIRouter(prefix="/customers", tags=["customers"])


def _get_customer_or_404(db: Session, business_id: uuid.UUID, customer_id: uuid.UUID):
    customer = CustomerRepository(db, business_id).get(customer_id)
    if customer is None:
        raise NotFoundError("Customer not found")
    return customer


@router.get("/{customer_id}/summary")
def get_customer_summary(
    customer_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("customers:read")),
):
    _get_customer_or_404(db, business_id, customer_id)
    total_paid, outstanding_balance, total_orders = CustomerRepository(db, business_id).financial_summary(customer_id)
    currency = db.query(Business.currency).filter(Business.id == business_id).scalar()
    data = CustomerFinancialSummary(total_paid=total_paid, outstanding_balance=outstanding_balance, total_orders=total_orders, currency=currency)
    return success(data=data.model_dump(mode="json"))


@router.get("/{customer_id}/statement")
def get_customer_statement(
    customer_id: uuid.UUID,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("customers:read")),
):
    result = CustomerStatementService(db, business_id).build(customer_id, page=page, page_size=page_size)
    return success(
        data={
            "business": CustomerStatementBusiness.model_validate(result["business"]).model_dump(mode="json"),
            "customer": CustomerStatementCustomer.model_validate(result["customer"]).model_dump(mode="json"),
            "summary": CustomerStatementSummary(**result["summary"]).model_dump(mode="json"),
            "generated_at": result["generated_at"].isoformat(),
            "rows": [CustomerStatementRow(**row).model_dump(mode="json") for row in result["rows"]],
        },
        meta=paginate_meta(page, page_size, result["total"]).model_dump(),
    )


@router.get("/{customer_id}/statement/pdf")
def download_customer_statement_pdf(
    customer_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("customers:read")),
):
    filename, content = CustomerStatementService(db, business_id).render_pdf(customer_id)
    return Response(
        content=content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{customer_id}/orders")
def get_customer_orders(
    customer_id: uuid.UUID,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("customers:read")),
):
    _get_customer_or_404(db, business_id, customer_id)
    items, total = OrderRepository(db, business_id).list(
        offset=(page - 1) * page_size, limit=page_size,
        order_by=Order.created_at.desc(), filters=[Order.customer_id == customer_id],
    )
    return success(
        data=[OrderSummary.from_model(order).model_dump(mode="json") for order in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )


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
    customer = _get_customer_or_404(db, business_id, customer_id)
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
