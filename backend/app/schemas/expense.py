import uuid
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, Field

from app.models.expense import Expense, ExpenseCategory
from app.models.payment import PaymentMethod


class ExpenseCreateRequest(BaseModel):
    category: ExpenseCategory
    description: str = Field(min_length=1, max_length=500)
    amount: Decimal = Field(gt=0)
    expense_date: date
    payment_method: PaymentMethod
    reference_number: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=2000)


class ExpenseUpdateRequest(BaseModel):
    """PATCH semantics -- only the fields present are changed. business_id,
    created_by, expense_number, currency, and timestamps are never client-editable."""

    category: ExpenseCategory | None = None
    description: str | None = Field(default=None, min_length=1, max_length=500)
    amount: Decimal | None = Field(default=None, gt=0)
    expense_date: date | None = None
    payment_method: PaymentMethod | None = None
    reference_number: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=2000)


class ExpenseRead(BaseModel):
    id: uuid.UUID
    expense_number: str
    category: ExpenseCategory
    description: str
    amount: Decimal
    currency: str
    expense_date: date
    payment_method: PaymentMethod
    reference_number: str | None
    notes: str | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ExpenseCategoryBreakdown(BaseModel):
    category: ExpenseCategory
    total_amount: Decimal
    count: int


class ExpenseSummary(BaseModel):
    total_amount: Decimal
    count: int
    currency: str
    by_category: list[ExpenseCategoryBreakdown]


__all__ = [
    "Expense",
    "ExpenseCreateRequest",
    "ExpenseUpdateRequest",
    "ExpenseRead",
    "ExpenseCategoryBreakdown",
    "ExpenseSummary",
]
