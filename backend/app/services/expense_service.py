import uuid
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.models.business import Business
from app.models.expense import Expense
from app.models.user import User
from app.repositories.expense_repository import ExpenseRepository
from app.schemas.expense import (
    ExpenseCategoryBreakdown,
    ExpenseCreateRequest,
    ExpenseSummary,
    ExpenseUpdateRequest,
)
from app.services.audit_service import AuditService


class ExpenseService:
    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id
        self.repo = ExpenseRepository(db, business_id)
        self.audit = AuditService(db)

    def create_expense(self, data: ExpenseCreateRequest, actor: User) -> Expense:
        business = self.db.get(Business, self.business_id)
        expense_number = self.repo.next_expense_number()

        expense = Expense(
            business_id=self.business_id,
            created_by=actor.id,
            expense_number=expense_number,
            currency=business.currency,
            **data.model_dump(),
        )
        self.repo.add(expense)

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="create_expense",
            entity_type="expense",
            entity_id=str(expense.id),
            new_value={"expense_number": expense_number, "amount": str(expense.amount), "category": expense.category.value},
        )
        self.db.commit()
        return expense

    def update_expense(self, expense_id: uuid.UUID, data: ExpenseUpdateRequest, actor: User) -> Expense:
        expense = self.repo.get(expense_id)
        if expense is None:
            raise NotFoundError("Expense not found")

        changes = data.model_dump(exclude_unset=True)
        old_value = {field: (str(getattr(expense, field)) if getattr(expense, field) is not None else None) for field in changes}
        for field, value in changes.items():
            setattr(expense, field, value)
        self.db.flush()

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="update_expense",
            entity_type="expense",
            entity_id=str(expense.id),
            old_value=old_value,
            new_value={field: (str(getattr(expense, field)) if getattr(expense, field) is not None else None) for field in changes},
        )
        self.db.commit()
        return expense

    def delete_expense(self, expense_id: uuid.UUID, actor: User) -> None:
        expense = self.repo.get(expense_id)
        if expense is None:
            raise NotFoundError("Expense not found")

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="delete_expense",
            entity_type="expense",
            entity_id=str(expense.id),
            old_value={"expense_number": expense.expense_number, "amount": str(expense.amount)},
        )
        self.repo.delete(expense)
        self.db.commit()

    def get_expense(self, expense_id: uuid.UUID) -> Expense:
        expense = self.repo.get(expense_id)
        if expense is None:
            raise NotFoundError("Expense not found")
        return expense

    def get_summary(self, filters: list) -> ExpenseSummary:
        """Totals over the same filter set the list endpoint uses, so the
        summary cards always describe exactly what's on screen. Structured as
        a single grouped query so a later Reports/P&L feature can reuse the
        same shape without re-deriving it."""
        business = self.db.get(Business, self.business_id)

        base = select(Expense).where(Expense.business_id == self.business_id)
        for condition in filters:
            base = base.where(condition)
        subquery = base.subquery()

        total_row = self.db.execute(
            select(func.coalesce(func.sum(subquery.c.amount), 0), func.count(subquery.c.id))
        ).one()
        total_amount, count = Decimal(total_row[0]), total_row[1]

        breakdown_rows = self.db.execute(
            select(subquery.c.category, func.sum(subquery.c.amount), func.count(subquery.c.id))
            .group_by(subquery.c.category)
            .order_by(func.sum(subquery.c.amount).desc())
        ).all()

        return ExpenseSummary(
            total_amount=total_amount,
            count=count,
            currency=business.currency,
            by_category=[
                ExpenseCategoryBreakdown(category=row[0], total_amount=Decimal(row[1]), count=row[2])
                for row in breakdown_rows
            ],
        )
