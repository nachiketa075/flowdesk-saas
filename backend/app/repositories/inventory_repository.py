from sqlalchemy.orm import joinedload

from app.models.inventory_transaction import InventoryTransaction
from app.repositories.base import TenantScopedRepository


class InventoryTransactionRepository(TenantScopedRepository[InventoryTransaction]):
    model = InventoryTransaction

    def _base_query(self):
        return super()._base_query().options(joinedload(InventoryTransaction.product))
