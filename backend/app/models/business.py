from sqlalchemy import JSON, Boolean, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class Business(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """The tenant root. Every other business-scoped table has a business_id FK to this."""

    __tablename__ = "businesses"

    name: Mapped[str] = mapped_column(String(255), nullable=False)
    legal_name: Mapped[str | None] = mapped_column(String(255))
    email: Mapped[str | None] = mapped_column(String(255))
    phone: Mapped[str | None] = mapped_column(String(50))
    address: Mapped[str | None] = mapped_column(String(500))
    city: Mapped[str | None] = mapped_column(String(120))
    state: Mapped[str | None] = mapped_column(String(120))
    country: Mapped[str | None] = mapped_column(String(120))
    postal_code: Mapped[str | None] = mapped_column(String(10))
    tax_id: Mapped[str | None] = mapped_column(String(100))
    currency: Mapped[str] = mapped_column(String(3), default="USD", nullable=False)

    # Business rule toggles
    allow_backorder: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    low_stock_notifications_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    default_tax_rate: Mapped[float] = mapped_column(default=0.0, nullable=False)

    # Atomic sequence counters for human-readable document numbers
    next_order_seq: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    next_invoice_seq: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    next_quotation_seq: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    next_expense_seq: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    next_purchase_order_seq: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    settings: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)

    users: Mapped[list["User"]] = relationship(back_populates="business", cascade="all, delete-orphan")  # noqa: F821
