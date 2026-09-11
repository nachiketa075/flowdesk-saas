import uuid

from sqlalchemy.orm import Session

from app.core.exceptions import BusinessRuleError, NotFoundError, ValidationAppError
from app.models.business import Business
from app.models.inventory_transaction import InventoryTransaction, InventoryTransactionType
from app.models.notification import NotificationType
from app.models.product import Product
from app.models.user import User
from app.repositories.inventory_repository import InventoryTransactionRepository
from app.repositories.product_repository import ProductRepository
from app.services.audit_service import AuditService
from app.services.notification_service import NotificationService

# Manual API callers may only record these -- SOLD is written exclusively by
# OrderService as part of confirming an order, so it always carries an order
# reference and can never be faked as a standalone "sale" adjustment.
MANUAL_TRANSACTION_TYPES = {
    InventoryTransactionType.RECEIVED,
    InventoryTransactionType.ADJUSTED,
    InventoryTransactionType.RETURNED,
}


class InventoryService:
    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id
        self.product_repo = ProductRepository(db, business_id)
        self.tx_repo = InventoryTransactionRepository(db, business_id)
        self.audit = AuditService(db)
        self.notifications = NotificationService(db)

    def apply_transaction(
        self,
        *,
        product: Product,
        type: InventoryTransactionType,
        quantity_delta: int,
        reference_type: str | None = None,
        reference_id: str | None = None,
        note: str | None = None,
        actor_id: uuid.UUID | None = None,
        allow_negative: bool = False,
    ) -> InventoryTransaction:
        """Core stock mutation. Caller must already hold a row lock on `product`
        (see ProductRepository.get_for_update) and control the transaction/commit
        boundary -- this only flushes, so it composes inside a larger unit of work
        such as order confirmation.
        """
        new_stock = product.current_stock + quantity_delta
        if new_stock < 0 and not allow_negative:
            raise BusinessRuleError(
                f"Insufficient stock for {product.name}: {product.current_stock} available, "
                f"{-quantity_delta} requested"
            )

        was_below_minimum = product.current_stock <= product.minimum_stock
        product.current_stock = new_stock

        transaction = InventoryTransaction(
            business_id=self.business_id,
            product_id=product.id,
            type=type,
            quantity=quantity_delta,
            resulting_stock=new_stock,
            reference_type=reference_type,
            reference_id=reference_id,
            note=note,
            created_by=actor_id,
        )
        self.db.add(transaction)
        self.db.flush()

        now_below_minimum = new_stock <= product.minimum_stock
        if now_below_minimum and not was_below_minimum:
            business = self.db.get(Business, self.business_id)
            if business and business.low_stock_notifications_enabled:
                self.notifications.create(
                    business_id=self.business_id,
                    type=NotificationType.LOW_STOCK,
                    title=f"Low stock: {product.name}",
                    message=f"{product.name} ({product.sku}) is at {new_stock} {product.unit}, "
                    f"at or below the minimum of {product.minimum_stock}.",
                    entity_type="product",
                    entity_id=str(product.id),
                )

        return transaction

    def adjust_stock(
        self,
        *,
        product_id: uuid.UUID,
        type: InventoryTransactionType,
        quantity_delta: int,
        note: str | None,
        actor: User,
    ) -> InventoryTransaction:
        if type not in MANUAL_TRANSACTION_TYPES:
            raise ValidationAppError(f"{type.value} transactions cannot be recorded manually")
        if quantity_delta == 0:
            raise ValidationAppError("quantity_delta must not be zero")

        product = self.product_repo.get_for_update(product_id)
        if product is None:
            raise NotFoundError("Product not found")

        transaction = self.apply_transaction(
            product=product,
            type=type,
            quantity_delta=quantity_delta,
            reference_type="manual",
            note=note,
            actor_id=actor.id,
        )

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="adjust_inventory",
            entity_type="product",
            entity_id=str(product.id),
            old_value={"stock": product.current_stock - quantity_delta},
            new_value={"stock": product.current_stock, "type": type.value, "delta": quantity_delta},
        )
        self.db.commit()
        return transaction

    def list_for_product(self, product_id: uuid.UUID, *, offset: int = 0, limit: int = 50):
        return self.tx_repo.list(
            offset=offset,
            limit=limit,
            order_by=InventoryTransaction.created_at.desc(),
            filters=[InventoryTransaction.product_id == product_id],
        )

    def list_all(self, *, offset: int = 0, limit: int = 50, filters: list | None = None):
        return self.tx_repo.list(
            offset=offset, limit=limit, order_by=InventoryTransaction.created_at.desc(), filters=filters
        )
