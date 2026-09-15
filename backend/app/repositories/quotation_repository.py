import uuid
from datetime import datetime, timezone

from sqlalchemy import or_
from sqlalchemy.orm import joinedload

from app.models.business import Business
from app.models.customer import Customer
from app.models.quotation import Quotation, QuotationItem
from app.repositories.base import TenantScopedRepository


class QuotationRepository(TenantScopedRepository[Quotation]):
    model = Quotation

    def _base_query(self):
        # Same reasoning as OrderRepository: don't eager-load `.items` into the
        # list/count query (one-to-many would multiply/corrupt pagination).
        return super()._base_query().options(joinedload(Quotation.customer))

    def list(self, *, search: str | None = None, **kwargs):
        filters = list(kwargs.pop("filters", None) or [])
        if search:
            pattern = f"%{search}%"
            filters.append(
                or_(Quotation.quotation_number.ilike(pattern), Quotation.customer.has(Customer.name.ilike(pattern)))
            )
        return super().list(filters=filters, **kwargs)

    def get_for_update(self, quotation_id: uuid.UUID) -> Quotation | None:
        return (
            self.db.query(Quotation)
            .filter(Quotation.business_id == self.business_id, Quotation.id == quotation_id)
            .populate_existing()
            .with_for_update()
            .one_or_none()
        )

    def get_with_items(self, quotation_id: uuid.UUID) -> Quotation | None:
        query = (
            self._base_query()
            .options(joinedload(Quotation.items).joinedload(QuotationItem.product))
            .where(Quotation.id == quotation_id)
        )
        return self.db.execute(query).unique().scalar_one_or_none()

    def next_quotation_number(self) -> str:
        """Same row-locked sequence pattern as OrderRepository.next_order_number
        / InvoiceService.next_invoice_number."""
        business = (
            self.db.query(Business)
            .filter(Business.id == self.business_id)
            .populate_existing()
            .with_for_update()
            .one()
        )
        seq = business.next_quotation_seq
        business.next_quotation_seq = seq + 1
        self.db.flush()
        year = datetime.now(timezone.utc).year
        return f"QUO-{year}-{seq:06d}"
