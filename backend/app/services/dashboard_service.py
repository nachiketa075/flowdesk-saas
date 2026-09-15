import uuid
from datetime import timedelta
from decimal import Decimal

from sqlalchemy import and_, case, func, select
from sqlalchemy.orm import Session

from app.models.business import Business
from app.models.customer import Customer
from app.models.invoice import Invoice, InvoiceStatus
from app.models.order import Order
from app.models.product import Product
from app.models.user import User
from app.repositories.report_repository import ReportRepository
from app.schemas.report import ReportFilters
from app.services.invoice_calculations import money
from app.services.permission_service import role_has_permission
from app.utils.date_ranges import DateRangePreset, resolve_date_range

RECENT_ORDERS_LIMIT = 5
INVENTORY_ALERTS_LIMIT = 5

# The invoice module's authoritative "outstanding" set: draft, paid and
# cancelled invoices never contribute a balance owed to the business.
OUTSTANDING_INVOICE_STATUSES = [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE]


class DashboardService:
    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id
        self.window = resolve_date_range(DateRangePreset.LAST_30_DAYS)
        self.filters = ReportFilters(preset=DateRangePreset.LAST_30_DAYS)
        self.repo = ReportRepository(db, business_id, self.window)
        self.currency = db.get(Business, business_id).currency

    def _outstanding_invoice_balance(self) -> Decimal:
        return self.db.execute(
            select(func.coalesce(func.sum(Invoice.balance_due), Decimal("0.00"))).where(
                Invoice.business_id == self.business_id,
                Invoice.status.in_(OUTSTANDING_INVOICE_STATUSES),
            )
        ).scalar_one()

    def _customer_count(self) -> int:
        return self.db.execute(
            select(func.count(Customer.id)).where(Customer.business_id == self.business_id)
        ).scalar_one()

    def _product_count(self) -> int:
        return self.db.execute(
            select(func.count(Product.id)).where(Product.business_id == self.business_id)
        ).scalar_one()

    def _recent_orders(self) -> list[dict]:
        query = (
            select(
                Order.id, Order.order_number, Customer.name.label("customer_name"),
                Order.status, Order.total, Order.created_at,
            )
            .join(Customer, and_(Customer.id == Order.customer_id, Customer.business_id == self.business_id))
            .where(Order.business_id == self.business_id)
            .order_by(Order.created_at.desc())
            .limit(RECENT_ORDERS_LIMIT)
        )
        rows = self.db.execute(query).mappings().all()
        return [{**dict(row), "currency": self.currency} for row in rows]

    def _inventory_alerts(self) -> list[dict]:
        stock_state = case(
            (Product.current_stock <= 0, "OUT_OF_STOCK"),
            else_="LOW_STOCK",
        )
        severity = case(
            (Product.current_stock <= 0, 0),
            else_=1,
        )
        query = (
            select(
                Product.id, Product.name.label("product_name"), Product.sku,
                Product.current_stock, Product.minimum_stock, stock_state.label("stock_state"),
            )
            .where(Product.business_id == self.business_id, Product.current_stock <= Product.minimum_stock)
            .order_by(severity, Product.current_stock.asc(), Product.name.asc())
            .limit(INVENTORY_ALERTS_LIMIT)
        )
        rows = self.db.execute(query).mappings().all()
        return [dict(row) for row in rows]

    def summary(self, actor: User) -> dict:
        sales = self.repo.sales(self.filters)["summary"]
        revenue = self.repo.revenue(self.filters)
        inventory_summary = self.repo.inventory(self.filters, offset=0, limit=0)["summary"]

        can_read_orders = role_has_permission(actor.role.name, "orders:read")
        can_read_inventory = role_has_permission(actor.role.name, "inventory:read") or role_has_permission(
            actor.role.name, "products:read"
        )

        return {
            "period": {
                "preset": DateRangePreset.LAST_30_DAYS.value,
                "start_date": self.window.start.date(),
                "end_date": (self.window.end - timedelta(days=1)).date(),
            },
            "currency": self.currency,
            "metrics": {
                "collected_revenue": money(revenue["summary"]["total_collected"]),
                "orders": sales["order_count"],
                "customers": self._customer_count(),
                "products": self._product_count(),
                "outstanding_invoice_balance": self._outstanding_invoice_balance(),
                "low_stock_products": inventory_summary["low_stock_products"] + inventory_summary["out_of_stock_products"],
            },
            "revenue_trend": [
                {"period": row["period"], "collected": money(row["collected"])} for row in revenue["timeline"]
            ],
            "recent_orders": self._recent_orders() if can_read_orders else [],
            "inventory_alerts": self._inventory_alerts() if can_read_inventory else [],
        }
