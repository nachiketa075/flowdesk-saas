import uuid
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import BusinessRuleError, NotFoundError
from app.models.business import Business
from app.models.invoice import InvoiceStatus
from app.models.notification import NotificationType
from app.models.order import Order, PaymentStatus
from app.models.payment import Payment, PaymentRecordStatus
from app.models.user import User
from app.repositories.order_repository import OrderRepository
from app.repositories.invoice_repository import InvoiceRepository
from app.repositories.payment_repository import PaymentRepository
from app.schemas.payment import PaymentCreateRequest, PaymentUpdateRequest
from app.services.audit_service import AuditService
from app.services.invoice_service import InvoiceService
from app.services.notification_service import NotificationService
from app.services.payment_gateway import get_payment_gateway


ALLOWED_PAYMENT_STATUS_TRANSITIONS = {
    PaymentRecordStatus.PENDING: {PaymentRecordStatus.COMPLETED, PaymentRecordStatus.FAILED},
    PaymentRecordStatus.FAILED: {PaymentRecordStatus.PENDING, PaymentRecordStatus.COMPLETED},
    PaymentRecordStatus.COMPLETED: {PaymentRecordStatus.REFUNDED},
    PaymentRecordStatus.REFUNDED: set(),
}


class PaymentService:
    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id
        self.repo = PaymentRepository(db, business_id)
        self.order_repo = OrderRepository(db, business_id)
        self.audit = AuditService(db)
        self.notifications = NotificationService(db)
        self.gateway = get_payment_gateway()

    def _recompute_order_payment_status(self, order: Order) -> None:
        if order.status == "REFUNDED":
            order.payment_status = PaymentStatus.REFUNDED
            return

        paid_total = self.db.execute(
            select(func.coalesce(func.sum(Payment.amount), 0)).where(
                Payment.order_id == order.id, Payment.status == PaymentRecordStatus.COMPLETED
            )
        ).scalar_one()
        paid_total = Decimal(paid_total)

        if paid_total <= 0:
            order.payment_status = PaymentStatus.PENDING
        elif paid_total < order.total:
            order.payment_status = PaymentStatus.PARTIALLY_PAID
        else:
            order.payment_status = PaymentStatus.PAID

    def record_payment(self, data: PaymentCreateRequest, actor: User) -> Payment:
        # Serialize payments for an order so aggregate order/invoice balances
        # cannot be overwritten by two concurrent payment requests.
        order = self.order_repo.get_for_update(data.order_id)
        if order is None:
            raise NotFoundError("Order not found")

        result = self.gateway.charge(amount=data.amount, method=data.method, reference_number=data.reference_number)

        invoice = InvoiceRepository(self.db, self.business_id).get_by_order(order.id)
        payment = Payment(
            business_id=self.business_id,
            order_id=order.id,
            customer_id=order.customer_id,
            invoice_id=(invoice.id if invoice is not None and invoice.status != InvoiceStatus.CANCELLED else None),
            amount=data.amount,
            method=data.method,
            status=data.status if data.status else result.status,
            reference_number=data.reference_number,
        )
        self.repo.add(payment)
        self.db.flush()

        self._recompute_order_payment_status(order)
        InvoiceService(self.db, self.business_id).reconcile_for_order(order.id)

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="record_payment",
            entity_type="payment",
            entity_id=str(payment.id),
            new_value={"order_id": str(order.id), "amount": str(data.amount), "method": data.method.value},
        )

        if payment.status == PaymentRecordStatus.COMPLETED:
            business = self.db.get(Business, self.business_id)
            self.notifications.create(
                business_id=self.business_id,
                type=NotificationType.PAYMENT_RECEIVED,
                title=f"Payment received for {order.order_number}",
                message=f"{business.currency} {data.amount} received via {data.method.value.replace('_', ' ').title()}.",
                entity_type="order",
                entity_id=str(order.id),
            )

        self.db.commit()
        self.db.refresh(payment, attribute_names=["order", "customer"])
        return payment

    def update_payment(self, payment_id: uuid.UUID, data: PaymentUpdateRequest, actor: User) -> Payment:
        payment = self.repo.get(payment_id)
        if payment is None:
            raise NotFoundError("Payment not found")

        if (
            data.status is not None
            and data.status != payment.status
            and data.status not in ALLOWED_PAYMENT_STATUS_TRANSITIONS[payment.status]
        ):
            raise BusinessRuleError(
                f"Payment status cannot change from {payment.status.value} to {data.status.value}."
            )

        old_status = payment.status
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(payment, field, value)
        self.db.flush()

        order = self.order_repo.get_for_update(payment.order_id)
        if order is not None:
            self._recompute_order_payment_status(order)
            InvoiceService(self.db, self.business_id).reconcile_for_order(order.id)

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="update_payment",
            entity_type="payment",
            entity_id=str(payment.id),
            old_value={"status": old_status.value},
            new_value={"status": payment.status.value},
        )
        self.db.commit()
        self.db.refresh(payment, attribute_names=["order", "customer"])
        return payment
