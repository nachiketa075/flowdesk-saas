import uuid
from datetime import datetime, timezone

from sqlalchemy.orm import joinedload

from app.models.business import Business
from app.models.order import Order, OrderItem
from app.repositories.base import TenantScopedRepository


class OrderRepository(TenantScopedRepository[Order]):
    model = Order
    search_fields = ("order_number",)

    def _base_query(self):
        # Deliberately NOT eager-loading `.items` here: it's a one-to-many, and
        # joining it into the list/count query used by list() would multiply rows
        # per order-with-multiple-items and corrupt both pagination and totals.
        # Use get_with_items() for the single-order + line-items shape instead.
        return super()._base_query().options(joinedload(Order.customer))

    def get_for_update(self, order_id: uuid.UUID) -> Order | None:
        """See ProductRepository.get_for_update: populate_existing() ensures a
        copy of this order already in the identity map gets refreshed from the
        locked row rather than silently keeping stale attribute values."""
        return (
            self.db.query(Order)
            .filter(Order.business_id == self.business_id, Order.id == order_id)
            .populate_existing()
            .with_for_update()
            .one_or_none()
        )

    def get_with_items(self, order_id: uuid.UUID) -> Order | None:
        query = (
            self._base_query()
            .options(joinedload(Order.items).joinedload(OrderItem.product))
            .where(Order.id == order_id)
        )
        return self.db.execute(query).unique().scalar_one_or_none()

    def next_order_number(self) -> str:
        """Atomically claims the next order number for this business. Locking the
        businesses row serializes concurrent order creation so two requests can
        never be handed the same number."""
        business = (
            self.db.query(Business)
            .filter(Business.id == self.business_id)
            .populate_existing()
            .with_for_update()
            .one()
        )
        seq = business.next_order_seq
        business.next_order_seq = seq + 1
        self.db.flush()
        year = datetime.now(timezone.utc).year
        return f"ORD-{year}-{seq:06d}"
