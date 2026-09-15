import uuid
from datetime import date
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import CheckConstraint, Date, Enum, ForeignKey, Index, Numeric, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class QuotationStatus(StrEnum):
    DRAFT = "DRAFT"
    SENT = "SENT"
    ACCEPTED = "ACCEPTED"
    REJECTED = "REJECTED"
    EXPIRED = "EXPIRED"
    CONVERTED = "CONVERTED"


class Quotation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "quotations"
    __table_args__ = (
        Index("ix_quotations_business_number_unique", "business_id", "quotation_number", unique=True),
        Index("ix_quotations_business_created_at", "business_id", "created_at"),
        CheckConstraint("valid_until >= issue_date", name="ck_quotations_valid_until"),
        CheckConstraint("subtotal >= 0 AND discount >= 0 AND tax >= 0 AND total >= 0", name="ck_quotations_amounts"),
    )

    business_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False, index=True
    )
    customer_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("customers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    # Set only once, at the moment of conversion. A plain (non-partial) unique
    # constraint on a nullable column is enough here: Postgres treats every
    # NULL as distinct, so many quotations can be un-converted, but no two
    # quotations can ever point at the same order -- a second line of defense
    # against double conversion beyond the status check.
    converted_order_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("orders.id", ondelete="SET NULL"), unique=True, index=True
    )

    quotation_number: Mapped[str] = mapped_column(String(30), nullable=False)
    # Snapshotted from Business.currency at creation time, same rationale as
    # InvoiceItem's price snapshot: a quotation must keep displaying the
    # currency it was quoted in even if the business's currency setting
    # changes later.
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    status: Mapped[QuotationStatus] = mapped_column(
        Enum(QuotationStatus, name="quotation_status"), nullable=False, default=QuotationStatus.DRAFT
    )
    issue_date: Mapped[date] = mapped_column(Date, nullable=False)
    valid_until: Mapped[date] = mapped_column(Date, nullable=False)

    subtotal: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    discount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    tax: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))

    notes: Mapped[str | None] = mapped_column(String(2000))

    customer: Mapped["Customer"] = relationship()  # noqa: F821
    creator: Mapped["User | None"] = relationship()  # noqa: F821
    converted_order: Mapped["Order | None"] = relationship()  # noqa: F821
    items: Mapped[list["QuotationItem"]] = relationship(back_populates="quotation", cascade="all, delete-orphan")


class QuotationItem(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "quotation_items"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_quotation_items_quantity"),
        CheckConstraint(
            "unit_price >= 0 AND discount >= 0 AND tax >= 0 AND line_total >= 0",
            name="ck_quotation_items_amounts",
        ),
    )

    quotation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("quotations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Nullable + SET NULL, not RESTRICT: a quotation is a sent snapshot
    # document (like an invoice), so deleting a discontinued product must
    # never be blocked by an old quote that merely mentioned it once.
    product_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("products.id", ondelete="SET NULL"), index=True
    )
    product_name: Mapped[str] = mapped_column(String(255), nullable=False)
    sku: Mapped[str] = mapped_column(String(100), nullable=False)

    quantity: Mapped[int] = mapped_column(nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    discount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    tax: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    line_total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)

    quotation: Mapped["Quotation"] = relationship(back_populates="items")
    product: Mapped["Product | None"] = relationship()  # noqa: F821
