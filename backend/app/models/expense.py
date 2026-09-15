import uuid
from datetime import date
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import CheckConstraint, Date, Enum, ForeignKey, Index, Numeric, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin
from app.models.payment import PaymentMethod


class ExpenseCategory(StrEnum):
    RENT = "RENT"
    UTILITIES = "UTILITIES"
    SALARIES = "SALARIES"
    TRAVEL = "TRAVEL"
    OFFICE_SUPPLIES = "OFFICE_SUPPLIES"
    MARKETING = "MARKETING"
    SOFTWARE = "SOFTWARE"
    MAINTENANCE = "MAINTENANCE"
    TAXES_FEES = "TAXES_FEES"
    OTHER = "OTHER"


class Expense(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A standalone business expense record. No accounting ledger or P&L yet --
    this is just a categorized, searchable log of money the business spent,
    structured so a later Reports/P&L feature can query it cleanly."""

    __tablename__ = "expenses"
    __table_args__ = (
        Index("ix_expenses_business_number_unique", "business_id", "expense_number", unique=True),
        Index("ix_expenses_business_expense_date", "business_id", "expense_date"),
        CheckConstraint("amount > 0", name="ck_expenses_amount_positive"),
    )

    business_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), index=True
    )

    expense_number: Mapped[str] = mapped_column(String(30), nullable=False)
    category: Mapped[ExpenseCategory] = mapped_column(Enum(ExpenseCategory, name="expense_category"), nullable=False)
    description: Mapped[str] = mapped_column(String(500), nullable=False)

    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    # Snapshotted from Business.currency at creation time -- same rationale as
    # Quotation.currency: an expense must keep displaying the currency it was
    # recorded in even if the business's currency setting changes later.
    currency: Mapped[str] = mapped_column(String(3), nullable=False)

    expense_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    payment_method: Mapped[PaymentMethod] = mapped_column(
        Enum(PaymentMethod, name="payment_method"), nullable=False
    )
    reference_number: Mapped[str | None] = mapped_column(String(100))
    notes: Mapped[str | None] = mapped_column(String(2000))

    creator: Mapped["User | None"] = relationship()  # noqa: F821
