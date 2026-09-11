import uuid

from sqlalchemy.orm import joinedload

from app.models.product import Product
from app.repositories.base import TenantScopedRepository


class ProductRepository(TenantScopedRepository[Product]):
    model = Product
    search_fields = ("name", "sku")

    def _base_query(self):
        return super()._base_query().options(joinedload(Product.category), joinedload(Product.supplier))

    def get_for_update(self, product_id: uuid.UUID) -> Product | None:
        """Locks the row (SELECT ... FOR UPDATE) so concurrent order confirmations
        or stock adjustments on the same product serialize instead of racing.

        `populate_existing()` is required here: if this product was already loaded
        into the session's identity map earlier in the same unit of work (e.g. via
        a plain `.get()` while building order items), SQLAlchemy would otherwise
        return that cached Python object as-is without refreshing its attributes
        from this query -- silently defeating the lock, since the caller would see
        the stale pre-lock stock value even though the row-level lock itself was
        correctly acquired after waiting for the other transaction to commit.
        """
        return (
            self.db.query(Product)
            .filter(Product.business_id == self.business_id, Product.id == product_id)
            .populate_existing()
            .with_for_update()
            .one_or_none()
        )
