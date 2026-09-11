import uuid
from datetime import datetime, timezone

from sqlalchemy import or_
from sqlalchemy.orm import joinedload

from app.models.business import Business
from app.models.invoice import Invoice, InvoiceItem
from app.models.payment import Payment
from app.repositories.base import TenantScopedRepository


class InvoiceRepository(TenantScopedRepository[Invoice]):
    model = Invoice

    def _base_query(self):
        return super()._base_query().options(joinedload(Invoice.order))

    def get_for_update(self, invoice_id: uuid.UUID) -> Invoice | None:
        return (
            self.db.query(Invoice)
            .filter(Invoice.business_id == self.business_id, Invoice.id == invoice_id)
            .populate_existing()
            .with_for_update()
            .one_or_none()
        )

    def get_by_order(self, order_id: uuid.UUID) -> Invoice | None:
        return self.db.execute(self._base_query().where(Invoice.order_id == order_id)).scalar_one_or_none()

    def get_with_details(self, invoice_id: uuid.UUID) -> Invoice | None:
        query = (
            super()
            ._base_query()
            .options(
                joinedload(Invoice.order),
                joinedload(Invoice.items).joinedload(InvoiceItem.product),
                joinedload(Invoice.payments).joinedload(Payment.order),
                joinedload(Invoice.payments).joinedload(Payment.customer),
            )
            .where(Invoice.id == invoice_id)
        )
        return self.db.execute(query).unique().scalar_one_or_none()

    def list(self, *, search: str | None = None, **kwargs):
        filters = list(kwargs.pop("filters", None) or [])
        if search:
            pattern = f"%{search}%"
            filters.append(or_(Invoice.invoice_number.ilike(pattern), Invoice.customer_name.ilike(pattern)))
        return super().list(filters=filters, **kwargs)

    def next_invoice_number(self) -> str:
        business = (
            self.db.query(Business)
            .filter(Business.id == self.business_id)
            .populate_existing()
            .with_for_update()
            .one()
        )
        seq = business.next_invoice_seq
        business.next_invoice_seq = seq + 1
        self.db.flush()
        return f"INV-{datetime.now(timezone.utc).year}-{seq:06d}"
