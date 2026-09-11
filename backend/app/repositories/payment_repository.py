import uuid
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import joinedload

from app.models.payment import Payment, PaymentRecordStatus
from app.repositories.base import TenantScopedRepository


class PaymentRepository(TenantScopedRepository[Payment]):
    model = Payment

    def _base_query(self):
        return super()._base_query().options(joinedload(Payment.order), joinedload(Payment.customer))

    def get_amount_paid(self, order_id: uuid.UUID) -> Decimal:
        """Sum of COMPLETED payments against an order -- the source of truth for
        OrderRead.amount_paid, kept here so every caller (order routes, reports)
        computes it the same way instead of re-deriving it ad hoc."""
        total = self.db.execute(
            select(func.coalesce(func.sum(Payment.amount), 0)).where(
                Payment.business_id == self.business_id,
                Payment.order_id == order_id,
                Payment.status == PaymentRecordStatus.COMPLETED,
            )
        ).scalar_one()
        return Decimal(total)
