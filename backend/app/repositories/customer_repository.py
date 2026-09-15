from decimal import Decimal

from sqlalchemy import func, select

from app.models.customer import Customer
from app.models.invoice import Invoice, InvoiceStatus
from app.models.order import Order, OrderStatus
from app.models.payment import Payment, PaymentRecordStatus
from app.repositories.base import TenantScopedRepository


class CustomerRepository(TenantScopedRepository[Customer]):
    model = Customer
    search_fields = ("name", "email", "phone", "company")

    def financial_summary(self, customer_id):
        active_orders = [OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.SHIPPED, OrderStatus.DELIVERED]
        active_invoices = [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.PAID, InvoiceStatus.OVERDUE]
        total_paid = select(func.coalesce(func.sum(Payment.amount), Decimal("0.00"))).where(
            Payment.business_id == self.business_id, Payment.customer_id == customer_id,
            Payment.status == PaymentRecordStatus.COMPLETED,
        ).scalar_subquery()
        outstanding = select(func.coalesce(func.sum(Invoice.balance_due), Decimal("0.00"))).where(
            Invoice.business_id == self.business_id, Invoice.customer_id == customer_id,
            Invoice.status.in_(active_invoices),
        ).scalar_subquery()
        order_count = select(func.count(Order.id)).where(
            Order.business_id == self.business_id, Order.customer_id == customer_id,
            Order.status.in_(active_orders),
        ).scalar_subquery()
        return self.db.execute(select(total_paid, outstanding, order_count)).one()
