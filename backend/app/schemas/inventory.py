import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.models.inventory_transaction import InventoryTransaction, InventoryTransactionType


class InventoryAdjustmentRequest(BaseModel):
    product_id: uuid.UUID
    type: InventoryTransactionType
    quantity_delta: int = Field(description="Signed change: positive to add stock, negative to remove")
    note: str | None = Field(default=None, max_length=500)


class InventoryTransactionRead(BaseModel):
    id: uuid.UUID
    product_id: uuid.UUID
    product_name: str
    product_sku: str
    type: InventoryTransactionType
    quantity: int
    resulting_stock: int
    reference_type: str | None
    reference_id: str | None
    note: str | None
    created_at: datetime

    model_config = {"from_attributes": True}

    @classmethod
    def from_model(cls, tx: InventoryTransaction) -> "InventoryTransactionRead":
        return cls(
            id=tx.id,
            product_id=tx.product_id,
            product_name=tx.product.name,
            product_sku=tx.product.sku,
            type=tx.type,
            quantity=tx.quantity,
            resulting_stock=tx.resulting_stock,
            reference_type=tx.reference_type,
            reference_id=tx.reference_id,
            note=tx.note,
            created_at=tx.created_at,
        )
