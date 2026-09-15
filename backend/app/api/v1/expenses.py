import uuid
from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.responses import success
from app.models.expense import Expense, ExpenseCategory
from app.models.user import User
from app.repositories.expense_repository import ExpenseRepository
from app.schemas.common import paginate_meta
from app.schemas.expense import ExpenseCreateRequest, ExpenseRead, ExpenseSummary, ExpenseUpdateRequest
from app.services.expense_service import ExpenseService

router = APIRouter(prefix="/expenses", tags=["expenses"])


def _build_filters(
    category: ExpenseCategory | None,
    date_from: date | None,
    date_to: date | None,
    payment_method=None,
) -> list:
    filters = []
    if category is not None:
        filters.append(Expense.category == category)
    if date_from is not None:
        filters.append(Expense.expense_date >= date_from)
    if date_to is not None:
        filters.append(Expense.expense_date <= date_to)
    if payment_method is not None:
        filters.append(Expense.payment_method == payment_method)
    return filters


@router.get("")
def list_expenses(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    search: str | None = Query(default=None),
    category: ExpenseCategory | None = Query(default=None),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("expenses:read")),
):
    repo = ExpenseRepository(db, business_id)
    filters = _build_filters(category, date_from, date_to)
    items, total = repo.list(
        offset=(page - 1) * page_size,
        limit=page_size,
        order_by=Expense.expense_date.desc(),
        filters=filters,
        search=search,
    )
    return success(
        data=[ExpenseRead.model_validate(e).model_dump(mode="json") for e in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )


@router.get("/summary")
def get_expense_summary(
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    category: ExpenseCategory | None = Query(default=None),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("expenses:read")),
) -> dict:
    filters = _build_filters(category, date_from, date_to)
    summary: ExpenseSummary = ExpenseService(db, business_id).get_summary(filters)
    return success(data=summary.model_dump(mode="json"))


@router.get("/{expense_id}")
def get_expense(
    expense_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("expenses:read")),
):
    expense = ExpenseService(db, business_id).get_expense(expense_id)
    return success(data=ExpenseRead.model_validate(expense).model_dump(mode="json"))


@router.post("", status_code=201)
def create_expense(
    data: ExpenseCreateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("expenses:create")),
):
    expense = ExpenseService(db, business_id).create_expense(data, actor)
    return success(data=ExpenseRead.model_validate(expense).model_dump(mode="json"))


@router.patch("/{expense_id}")
def update_expense(
    expense_id: uuid.UUID,
    data: ExpenseUpdateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("expenses:update")),
):
    expense = ExpenseService(db, business_id).update_expense(expense_id, data, actor)
    return success(data=ExpenseRead.model_validate(expense).model_dump(mode="json"))


@router.delete("/{expense_id}")
def delete_expense(
    expense_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("expenses:delete")),
):
    ExpenseService(db, business_id).delete_expense(expense_id, actor)
    return success(data={"message": "Expense deleted"})
