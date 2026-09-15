import uuid
from datetime import datetime, timezone

from sqlalchemy import or_
from sqlalchemy.orm import joinedload

from app.models.business import Business
from app.models.purchase_order import PurchaseOrder, PurchaseOrderItem
from app.models.supplier import Supplier
from app.repositories.base import TenantScopedRepository


class PurchaseOrderRepository(TenantScopedRepository[PurchaseOrder]):
    model = PurchaseOrder

    def _base_query(self):
        # Same reasoning as OrderRepository/QuotationRepository: don't
        # eager-load `.items` into the list/count query (one-to-many would
        # multiply/corrupt pagination). Use get_with_items() instead.
        return super()._base_query().options(joinedload(PurchaseOrder.supplier))

    def list(self, *, search: str | None = None, **kwargs):
        filters = list(kwargs.pop("filters", None) or [])
        if search:
            pattern = f"%{search}%"
            filters.append(
                or_(
                    PurchaseOrder.purchase_order_number.ilike(pattern),
                    PurchaseOrder.supplier.has(Supplier.name.ilike(pattern)),
                )
            )
        return super().list(filters=filters, **kwargs)

    def get_for_update(self, purchase_order_id: uuid.UUID) -> PurchaseOrder | None:
        return (
            self.db.query(PurchaseOrder)
            .filter(PurchaseOrder.business_id == self.business_id, PurchaseOrder.id == purchase_order_id)
            .populate_existing()
            .with_for_update()
            .one_or_none()
        )

    def get_with_items(self, purchase_order_id: uuid.UUID) -> PurchaseOrder | None:
        query = (
            self._base_query()
            .options(joinedload(PurchaseOrder.items).joinedload(PurchaseOrderItem.product))
            .where(PurchaseOrder.id == purchase_order_id)
        )
        return self.db.execute(query).unique().scalar_one_or_none()

    def next_purchase_order_number(self) -> str:
        """Same row-locked sequence pattern as OrderRepository.next_order_number
        / QuotationRepository.next_quotation_number."""
        business = (
            self.db.query(Business)
            .filter(Business.id == self.business_id)
            .populate_existing()
            .with_for_update()
            .one()
        )
        seq = business.next_purchase_order_seq
        business.next_purchase_order_seq = seq + 1
        self.db.flush()
        year = datetime.now(timezone.utc).year
        return f"PO-{year}-{seq:06d}"
