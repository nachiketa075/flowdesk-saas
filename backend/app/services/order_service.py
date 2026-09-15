import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import BusinessRuleError, ConflictError, NotFoundError, ValidationAppError
from app.models.business import Business
from app.models.inventory_transaction import InventoryTransactionType
from app.models.invoice import Invoice, InvoiceStatus
from app.models.notification import NotificationType
from app.models.order import Order, OrderItem, OrderStatus, PaymentStatus
from app.models.user import User
from app.repositories.customer_repository import CustomerRepository
from app.repositories.order_repository import OrderRepository
from app.repositories.product_repository import ProductRepository
from app.schemas.order import OrderCreateRequest, OrderItemCreateRequest, OrderUpdateRequest
from app.services.audit_service import AuditService
from app.services.inventory_service import InventoryService
from app.services.notification_service import NotificationService

# Which statuses a new status may be reached from. PENDING -> CONFIRMED is
# deliberately absent: that transition goes through confirm_order() only,
# since it's the one that touches inventory and needs the row-locking +
# backorder logic, not the generic status-update path.
ALLOWED_TRANSITIONS: dict[OrderStatus, set[OrderStatus]] = {
    OrderStatus.PENDING: {OrderStatus.CANCELLED},
    OrderStatus.CONFIRMED: {OrderStatus.PROCESSING, OrderStatus.CANCELLED},
    OrderStatus.PROCESSING: {OrderStatus.SHIPPED, OrderStatus.CANCELLED},
    OrderStatus.SHIPPED: {OrderStatus.DELIVERED},
    OrderStatus.DELIVERED: {OrderStatus.REFUNDED},
    OrderStatus.CANCELLED: set(),
    OrderStatus.REFUNDED: set(),
}

# Statuses at which inventory has already been decremented (i.e. the order was
# confirmed at some point), so moving to CANCELLED/REFUNDED from here must
# restock what was sold.
STOCK_COMMITTED_STATUSES = {
    OrderStatus.CONFIRMED,
    OrderStatus.PROCESSING,
    OrderStatus.SHIPPED,
    OrderStatus.DELIVERED,
}


class OrderService:
    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id
        self.repo = OrderRepository(db, business_id)
        self.customer_repo = CustomerRepository(db, business_id)
        self.product_repo = ProductRepository(db, business_id)
        self.inventory = InventoryService(db, business_id)
        self.audit = AuditService(db)
        self.notifications = NotificationService(db)

    def _build_items(self, items_data: list[OrderItemCreateRequest]) -> tuple[list[OrderItem], Decimal]:
        items: list[OrderItem] = []
        subtotal = Decimal(0)

        for item_data in items_data:
            product = self.product_repo.get(item_data.product_id)
            if product is None:
                raise ValidationAppError(f"Product {item_data.product_id} does not exist in this business")

            unit_price = item_data.unit_price if item_data.unit_price is not None else Decimal(str(product.selling_price))
            line_total = (unit_price * item_data.quantity) - item_data.discount + item_data.tax
            subtotal += unit_price * item_data.quantity

            items.append(
                OrderItem(
                    product_id=product.id,
                    quantity=item_data.quantity,
                    unit_price=unit_price,
                    discount=item_data.discount,
                    tax=item_data.tax,
                    line_total=line_total,
                )
            )

        return items, subtotal

    def _compute_total(self, items: list[OrderItem], subtotal: Decimal, order_discount: Decimal, order_tax: Decimal) -> Decimal:
        items_discount = sum((item.discount for item in items), Decimal(0))
        items_tax = sum((item.tax for item in items), Decimal(0))
        return subtotal - items_discount + items_tax - order_discount + order_tax

    def create_order(self, data: OrderCreateRequest, actor: User) -> Order:
        customer = self.customer_repo.get(data.customer_id)
        if customer is None:
            raise ValidationAppError("customer_id does not refer to a customer in this business")

        business = self.db.get(Business, self.business_id)
        items, subtotal = self._build_items(data.items)
        total = self._compute_total(items, subtotal, data.discount, data.tax)
        order_number = self.repo.next_order_number()

        order = Order(
            business_id=self.business_id,
            customer_id=customer.id,
            order_number=order_number,
            status=OrderStatus.PENDING,
            payment_status=PaymentStatus.PENDING,
            subtotal=subtotal,
            discount=data.discount,
            tax=data.tax,
            total=total,
            notes=data.notes,
            items=items,
        )
        self.repo.add(order)

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="create_order",
            entity_type="order",
            entity_id=str(order.id),
            new_value={"order_number": order_number, "total": str(total)},
        )
        self.notifications.create(
            business_id=self.business_id,
            type=NotificationType.NEW_ORDER,
            title=f"New order {order_number}",
            message=f"Order {order_number} for {customer.name} totaling {business.currency} {total}.",
            entity_type="order",
            entity_id=str(order.id),
        )

        self.db.commit()
        return self.repo.get_with_items(order.id)

    def update_order(self, order_id: uuid.UUID, data: OrderUpdateRequest, actor: User) -> Order:
        order = self.repo.get(order_id)
        if order is None:
            raise NotFoundError("Order not found")
        if order.status != OrderStatus.PENDING:
            raise ConflictError("Only pending orders can be edited")

        if data.customer_id is not None:
            customer = self.customer_repo.get(data.customer_id)
            if customer is None:
                raise ValidationAppError("customer_id does not refer to a customer in this business")
            order.customer_id = customer.id

        if data.items is not None:
            for item in list(order.items):
                self.db.delete(item)
            self.db.flush()
            items, subtotal = self._build_items(data.items)
            for item in items:
                item.order_id = order.id
                self.db.add(item)
            order.subtotal = subtotal
            self.db.flush()
            self.db.refresh(order, attribute_names=["items"])
            order.total = self._compute_total(
                order.items, subtotal, data.discount if data.discount is not None else order.discount,
                data.tax if data.tax is not None else order.tax,
            )

        if data.discount is not None:
            order.discount = data.discount
        if data.tax is not None:
            order.tax = data.tax
        if data.items is None and (data.discount is not None or data.tax is not None):
            order.total = self._compute_total(order.items, order.subtotal, order.discount, order.tax)
        if data.notes is not None:
            order.notes = data.notes

        self.db.flush()
        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="update_order",
            entity_type="order",
            entity_id=str(order.id),
        )
        self.db.commit()
        return self.repo.get_with_items(order.id)

    def confirm_order(self, order_id: uuid.UUID, actor: User) -> Order:
        """Locks the order and every referenced product, validates stock, and
        decrements it -- all inside one DB transaction, so a failure partway
        through (e.g. insufficient stock on the third item) rolls everything
        back rather than leaving some products decremented and others not.
        """
        order = self.repo.get_for_update(order_id)
        if order is None:
            raise NotFoundError("Order not found")
        if order.status != OrderStatus.PENDING:
            raise ConflictError(f"Order must be PENDING to confirm (currently {order.status.value})")

        business = self.db.get(Business, self.business_id)
        items = self.db.execute(select(OrderItem).where(OrderItem.order_id == order.id)).scalars().all()

        for item in items:
            product = self.product_repo.get_for_update(item.product_id)
            if product is None:
                raise ValidationAppError(f"Product {item.product_id} no longer exists")

            self.inventory.apply_transaction(
                product=product,
                type=InventoryTransactionType.SOLD,
                quantity_delta=-item.quantity,
                reference_type="order",
                reference_id=str(order.id),
                actor_id=actor.id,
                allow_negative=business.allow_backorder,
            )

        order.status = OrderStatus.CONFIRMED
        order.confirmed_at = datetime.now(timezone.utc)

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="confirm_order",
            entity_type="order",
            entity_id=str(order.id),
        )
        self.db.commit()
        return self.repo.get_with_items(order.id)

    def update_status(self, order_id: uuid.UUID, new_status: OrderStatus, actor: User) -> Order:
        order = self.repo.get_for_update(order_id)
        if order is None:
            raise NotFoundError("Order not found")

        allowed = ALLOWED_TRANSITIONS.get(order.status, set())
        if new_status not in allowed:
            raise BusinessRuleError(
                f"Cannot move an order from {order.status.value} to {new_status.value}"
            )

        if new_status == OrderStatus.CANCELLED:
            active_invoice = self.db.execute(
                select(Invoice.id).where(
                    Invoice.business_id == self.business_id,
                    Invoice.order_id == order.id,
                    Invoice.status != InvoiceStatus.CANCELLED,
                )
            ).scalar_one_or_none()
            if active_invoice is not None:
                raise BusinessRuleError("Cancel the invoice before cancelling this order")

        old_status = order.status
        restock = old_status in STOCK_COMMITTED_STATUSES and new_status in (
            OrderStatus.CANCELLED,
            OrderStatus.REFUNDED,
        )

        if restock:
            items = self.db.execute(select(OrderItem).where(OrderItem.order_id == order.id)).scalars().all()
            for item in items:
                product = self.product_repo.get_for_update(item.product_id)
                if product is None:
                    continue
                self.inventory.apply_transaction(
                    product=product,
                    type=InventoryTransactionType.RETURNED,
                    quantity_delta=item.quantity,
                    reference_type="order",
                    reference_id=str(order.id),
                    actor_id=actor.id,
                )

        order.status = new_status
        if new_status == OrderStatus.REFUNDED:
            order.payment_status = PaymentStatus.REFUNDED

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="update_order_status",
            entity_type="order",
            entity_id=str(order.id),
            old_value={"status": old_status.value},
            new_value={"status": new_status.value},
        )
        self.db.commit()
        return self.repo.get_with_items(order.id)

    def get_order(self, order_id: uuid.UUID) -> Order:
        order = self.repo.get_with_items(order_id)
        if order is None:
            raise NotFoundError("Order not found")
        return order
