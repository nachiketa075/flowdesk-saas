import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import DateTime, Enum, ForeignKey, Index, String, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.mixins import UUIDPrimaryKeyMixin


class InventoryTransactionType(StrEnum):
    RECEIVED = "RECEIVED"
    SOLD = "SOLD"
    ADJUSTED = "ADJUSTED"
    RETURNED = "RETURNED"


class InventoryTransaction(UUIDPrimaryKeyMixin, Base):
    """Append-only ledger. `quantity` is a signed delta (positive = stock added,
    negative = stock removed); `products.current_stock` is always the sum of
    every transaction for that product, kept in sync by InventoryService in the
    same DB transaction that writes the ledger row."""

    __tablename__ = "inventory_transactions"
    __table_args__ = (Index("ix_inventory_tx_business_created", "business_id", "created_at"),)

    business_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False, index=True
    )
    product_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    type: Mapped[InventoryTransactionType] = mapped_column(
        Enum(InventoryTransactionType, name="inventory_transaction_type"), nullable=False
    )
    quantity: Mapped[int] = mapped_column(nullable=False)
    resulting_stock: Mapped[int] = mapped_column(nullable=False)

    reference_type: Mapped[str | None] = mapped_column(String(50))
    reference_id: Mapped[str | None] = mapped_column(String(100))
    note: Mapped[str | None] = mapped_column(String(500))

    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    product: Mapped["Product"] = relationship()  # noqa: F821
