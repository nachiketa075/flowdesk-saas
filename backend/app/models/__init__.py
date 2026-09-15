"""Importing this package registers every model on Base.metadata, which Alembic
autogenerate and `Base.metadata.create_all` (tests) rely on."""

from app.models.audit_log import AuditLog
from app.models.auth_tokens import PasswordResetToken, RefreshToken
from app.models.business import Business
from app.models.category import Category
from app.models.customer import Customer
from app.models.expense import Expense, ExpenseCategory
from app.models.inventory_transaction import InventoryTransaction, InventoryTransactionType
from app.models.invoice import Invoice, InvoiceItem, InvoiceStatus
from app.models.notification import Notification, NotificationType
from app.models.order import Order, OrderItem, OrderStatus, PaymentStatus
from app.models.payment import Payment, PaymentMethod, PaymentRecordStatus
from app.models.product import Product, ProductStatus
from app.models.purchase_order import PurchaseOrder, PurchaseOrderItem, PurchaseOrderStatus
from app.models.quotation import Quotation, QuotationItem, QuotationStatus
from app.models.rbac import Permission, Role, RolePermission
from app.models.supplier import Supplier
from app.models.user import User

__all__ = [
    "Business",
    "User",
    "Role",
    "Permission",
    "RolePermission",
    "RefreshToken",
    "PasswordResetToken",
    "AuditLog",
    "Category",
    "Supplier",
    "Customer",
    "Product",
    "ProductStatus",
    "InventoryTransaction",
    "InventoryTransactionType",
    "Invoice",
    "InvoiceItem",
    "InvoiceStatus",
    "Order",
    "OrderItem",
    "OrderStatus",
    "PaymentStatus",
    "Payment",
    "PaymentMethod",
    "PaymentRecordStatus",
    "Notification",
    "NotificationType",
    "Quotation",
    "QuotationItem",
    "QuotationStatus",
    "Expense",
    "ExpenseCategory",
    "PurchaseOrder",
    "PurchaseOrderItem",
    "PurchaseOrderStatus",
]
