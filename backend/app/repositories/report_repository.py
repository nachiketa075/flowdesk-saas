import uuid
from datetime import date
from decimal import Decimal

from sqlalchemy import String, and_, case, cast, distinct, func, or_, select
from sqlalchemy.orm import Session

from app.models.category import Category
from app.models.customer import Customer
from app.models.inventory_transaction import InventoryTransaction
from app.models.invoice import Invoice, InvoiceStatus
from app.models.order import Order, OrderItem, OrderStatus
from app.models.payment import Payment, PaymentRecordStatus
from app.models.product import Product
from app.models.supplier import Supplier
from app.schemas.report import ReportFilters
from app.utils.date_ranges import DateRange


ZERO = Decimal("0.00")
ACTIVE_ORDER_STATUSES = [
    OrderStatus.CONFIRMED,
    OrderStatus.PROCESSING,
    OrderStatus.SHIPPED,
    OrderStatus.DELIVERED,
]
ACTIVE_INVOICE_STATUSES = [
    InvoiceStatus.ISSUED,
    InvoiceStatus.PARTIALLY_PAID,
    InvoiceStatus.PAID,
    InvoiceStatus.OVERDUE,
]


class ReportRepository:
    """Tenant-scoped analytical queries. Aggregation stays in PostgreSQL; only
    grouped or paginated result rows leave this layer.
    """

    def __init__(self, db: Session, business_id: uuid.UUID, window: DateRange):
        self.db = db
        self.business_id = business_id
        self.window = window

    def _order_conditions(self, filters: ReportFilters):
        conditions = [
            Order.business_id == self.business_id,
            Order.created_at >= self.window.start,
            Order.created_at < self.window.end,
            Order.status.in_(ACTIVE_ORDER_STATUSES),
        ]
        if filters.order_status is not None:
            conditions.append(Order.status == filters.order_status)
        if filters.customer_id is not None:
            conditions.append(Order.customer_id == filters.customer_id)
        if filters.product_id is not None or filters.category_id is not None or filters.supplier_id is not None:
            product_match = select(OrderItem.order_id).join(Product, Product.id == OrderItem.product_id)
            if filters.product_id is not None:
                product_match = product_match.where(OrderItem.product_id == filters.product_id)
            if filters.category_id is not None:
                product_match = product_match.where(Product.category_id == filters.category_id)
            if filters.supplier_id is not None:
                product_match = product_match.where(Product.supplier_id == filters.supplier_id)
            conditions.append(Order.id.in_(product_match))
        return conditions

    @staticmethod
    def _bucket(column, grouping: str):
        postgres_unit = {
            "daily": "day",
            "weekly": "week",
            "monthly": "month",
        }[grouping]
        return func.date_trunc(postgres_unit, column)

    def sales(self, filters: ReportFilters, *, offset: int = 0, limit: int = 20, include_items: bool = False) -> dict:
        orders = select(
            Order.id,
            Order.created_at,
            Order.order_number,
            Order.customer_id,
            Order.status,
            Order.discount,
            Order.tax,
            Order.total,
        ).where(*self._order_conditions(filters)).subquery()
        line_totals = (
            select(
                OrderItem.order_id,
                func.sum(OrderItem.quantity).label("units_sold"),
                func.sum(OrderItem.quantity * OrderItem.unit_price).label("gross_sales"),
                func.sum(OrderItem.discount).label("line_discount"),
                func.sum(OrderItem.tax).label("line_tax"),
            )
            .join(orders, orders.c.id == OrderItem.order_id)
            .group_by(OrderItem.order_id)
            .subquery()
        )
        joined = orders.join(line_totals, line_totals.c.order_id == orders.c.id)
        summary = self.db.execute(
            select(
                func.count(orders.c.id).label("order_count"),
                func.coalesce(func.sum(line_totals.c.units_sold), 0).label("units_sold"),
                func.coalesce(func.sum(line_totals.c.gross_sales), 0).label("gross_sales"),
                func.coalesce(func.sum(line_totals.c.line_discount + orders.c.discount), 0).label("discounts"),
                func.coalesce(func.sum(line_totals.c.line_tax + orders.c.tax), 0).label("taxes"),
                func.coalesce(func.sum(orders.c.total), 0).label("net_sales"),
                func.coalesce(func.avg(orders.c.total), 0).label("average_order_value"),
            ).select_from(joined)
        ).mappings().one()
        bucket = self._bucket(orders.c.created_at, filters.group.value).label("period")
        timeline = self.db.execute(
            select(
                bucket,
                func.count(orders.c.id).label("order_count"),
                func.sum(line_totals.c.units_sold).label("units_sold"),
                func.sum(orders.c.total).label("net_sales"),
            )
            .select_from(joined)
            .group_by(bucket)
            .order_by(bucket)
        ).mappings().all()
        result = {"summary": dict(summary), "timeline": [dict(row) for row in timeline]}
        if not include_items:
            return result

        detail_query = (
            select(
                orders.c.id.label("order_id"),
                orders.c.order_number,
                orders.c.created_at.label("order_date"),
                orders.c.status,
                Customer.name.label("customer_name"),
                func.coalesce(line_totals.c.gross_sales, 0).label("gross_sales"),
                func.coalesce(line_totals.c.line_discount + orders.c.discount, 0).label("discounts"),
                func.coalesce(line_totals.c.line_tax + orders.c.tax, 0).label("taxes"),
                orders.c.total.label("net_sales"),
            )
            .select_from(joined)
            .join(Customer, and_(Customer.id == orders.c.customer_id, Customer.business_id == self.business_id))
        )
        result["total"] = self.db.execute(select(func.count()).select_from(detail_query.subquery())).scalar_one()
        rows = self.db.execute(detail_query.order_by(orders.c.created_at.desc()).offset(offset).limit(limit)).mappings().all()
        result["items"] = [dict(row) for row in rows]
        return result

    def revenue(self, filters: ReportFilters) -> dict:
        invoice_conditions = [
            Invoice.business_id == self.business_id,
            Invoice.invoice_date >= self.window.start.date(),
            Invoice.invoice_date < self.window.end.date(),
            Invoice.status.in_(ACTIVE_INVOICE_STATUSES),
        ]
        payment_conditions = [
            Payment.business_id == self.business_id,
            Payment.paid_at >= self.window.start,
            Payment.paid_at < self.window.end,
        ]
        if filters.customer_id is not None:
            invoice_conditions.append(Invoice.customer_id == filters.customer_id)
            payment_conditions.append(Payment.customer_id == filters.customer_id)

        invoice_metrics = self.db.execute(
            select(
                func.coalesce(func.sum(Invoice.total), 0).label("total_invoiced"),
                func.coalesce(func.sum(Invoice.balance_due), 0).label("outstanding"),
            ).where(*invoice_conditions)
        ).mappings().one()
        payment_metrics = self.db.execute(
            select(
                func.coalesce(
                    func.sum(case((Payment.status == PaymentRecordStatus.COMPLETED, Payment.amount), else_=0)), 0
                ).label("total_collected"),
                func.coalesce(
                    func.sum(case((Payment.status == PaymentRecordStatus.REFUNDED, Payment.amount), else_=0)), 0
                ).label("refunds"),
                func.coalesce(
                    func.avg(case((Payment.status == PaymentRecordStatus.COMPLETED, Payment.amount), else_=None)), 0
                ).label("average_payment"),
            ).where(*payment_conditions)
        ).mappings().one()
        bucket = self._bucket(Payment.paid_at, filters.group.value).label("period")
        timeline = self.db.execute(
            select(
                bucket,
                func.coalesce(
                    func.sum(case((Payment.status == PaymentRecordStatus.COMPLETED, Payment.amount), else_=0)), 0
                ).label("collected"),
                func.coalesce(
                    func.sum(case((Payment.status == PaymentRecordStatus.REFUNDED, Payment.amount), else_=0)), 0
                ).label("refunded"),
            )
            .where(*payment_conditions)
            .group_by(bucket)
            .order_by(bucket)
        ).mappings().all()
        total_collected = Decimal(payment_metrics["total_collected"])
        refunds = Decimal(payment_metrics["refunds"])
        return {
            "summary": {
                **dict(invoice_metrics),
                **dict(payment_metrics),
                "net_collected": total_collected - refunds,
            },
            "timeline": [dict(row) for row in timeline],
        }

    def product_performance(self, filters: ReportFilters, *, offset: int, limit: int, sort_by: str, sort_order: str):
        sales_conditions = self._order_conditions(filters)
        sales = (
            select(
                OrderItem.product_id,
                func.coalesce(func.sum(OrderItem.quantity), 0).label("units_sold"),
                func.coalesce(func.sum(OrderItem.quantity * OrderItem.unit_price), 0).label("gross_sales"),
                func.coalesce(func.sum(OrderItem.discount), 0).label("discounts"),
                func.coalesce(func.sum(OrderItem.line_total), 0).label("net_sales"),
                func.count(distinct(OrderItem.order_id)).label("order_count"),
            )
            .join(Order, Order.id == OrderItem.order_id)
            .where(*sales_conditions)
            .group_by(OrderItem.product_id)
            .subquery()
        )
        columns = {
            "units_sold": func.coalesce(sales.c.units_sold, 0),
            "revenue": func.coalesce(sales.c.net_sales, 0),
            "order_count": func.coalesce(sales.c.order_count, 0),
        }
        sort_column = columns[sort_by]
        order_by = sort_column.asc() if sort_order == "asc" else sort_column.desc()
        base_conditions = [Product.business_id == self.business_id]
        if filters.category_id is not None:
            base_conditions.append(Product.category_id == filters.category_id)
        if filters.product_id is not None:
            base_conditions.append(Product.id == filters.product_id)
        if filters.supplier_id is not None:
            base_conditions.append(Product.supplier_id == filters.supplier_id)
        query = (
            select(
                Product.id.label("product_id"),
                Product.name.label("product_name"),
                Product.sku,
                Category.name.label("category_name"),
                Supplier.name.label("supplier_name"),
                Product.current_stock,
                columns["units_sold"].label("units_sold"),
                func.coalesce(sales.c.gross_sales, 0).label("gross_sales"),
                func.coalesce(sales.c.discounts, 0).label("discounts"),
                columns["revenue"].label("net_sales"),
                columns["order_count"].label("order_count"),
            )
            .select_from(Product)
            .outerjoin(Category, and_(Category.id == Product.category_id, Category.business_id == self.business_id))
            .outerjoin(Supplier, and_(Supplier.id == Product.supplier_id, Supplier.business_id == self.business_id))
            .outerjoin(sales, sales.c.product_id == Product.id)
            .where(*base_conditions)
        )
        total = self.db.execute(select(func.count()).select_from(query.subquery())).scalar_one()
        rows = self.db.execute(query.order_by(order_by, Product.name).offset(offset).limit(limit)).mappings().all()
        return [dict(row) for row in rows], total

    def inventory(self, filters: ReportFilters, *, offset: int, limit: int):
        movements = (
            select(
                InventoryTransaction.product_id,
                func.count(InventoryTransaction.id).label("movement_count"),
                func.coalesce(
                    func.sum(case((InventoryTransaction.quantity > 0, InventoryTransaction.quantity), else_=0)), 0
                ).label("stock_in"),
                func.coalesce(
                    func.sum(case((InventoryTransaction.quantity < 0, -InventoryTransaction.quantity), else_=0)), 0
                ).label("stock_out"),
            )
            .where(
                InventoryTransaction.business_id == self.business_id,
                InventoryTransaction.created_at >= self.window.start,
                InventoryTransaction.created_at < self.window.end,
            )
            .group_by(InventoryTransaction.product_id)
            .subquery()
        )
        conditions = [Product.business_id == self.business_id]
        if filters.category_id is not None:
            conditions.append(Product.category_id == filters.category_id)
        if filters.product_id is not None:
            conditions.append(Product.id == filters.product_id)
        if filters.supplier_id is not None:
            conditions.append(Product.supplier_id == filters.supplier_id)
        status_expr = case(
            (Product.current_stock <= 0, "OUT_OF_STOCK"),
            (Product.current_stock <= Product.minimum_stock, "LOW_STOCK"),
            else_="HEALTHY",
        )
        query = (
            select(
                Product.id.label("product_id"), Product.name.label("product_name"), Product.sku,
                Category.name.label("category_name"), Product.current_stock, Product.minimum_stock,
                Supplier.name.label("supplier_name"),
                status_expr.label("inventory_status"),
                func.coalesce(movements.c.movement_count, 0).label("movement_count"),
                func.coalesce(movements.c.stock_in, 0).label("stock_in"),
                func.coalesce(movements.c.stock_out, 0).label("stock_out"),
                (Product.current_stock * Product.cost_price).label("inventory_value"),
            )
            .select_from(Product)
            .outerjoin(Category, and_(Category.id == Product.category_id, Category.business_id == self.business_id))
            .outerjoin(Supplier, and_(Supplier.id == Product.supplier_id, Supplier.business_id == self.business_id))
            .outerjoin(movements, movements.c.product_id == Product.id)
            .where(*conditions)
        )
        summary = self.db.execute(
            select(
                func.count(Product.id).label("total_products"),
                func.count(Product.id).filter(and_(Product.current_stock > 0, Product.current_stock <= Product.minimum_stock)).label("low_stock_products"),
                func.count(Product.id).filter(Product.current_stock <= 0).label("out_of_stock_products"),
                func.coalesce(func.sum(Product.current_stock * Product.cost_price), 0).label("inventory_value"),
            ).where(*conditions)
        ).mappings().one()
        total = self.db.execute(select(func.count()).select_from(query.subquery())).scalar_one()
        rows = self.db.execute(query.order_by(Product.name).offset(offset).limit(limit)).mappings().all()
        return {"summary": dict(summary), "items": [dict(row) for row in rows], "total": total}

    def customers(self, filters: ReportFilters, *, offset: int, limit: int, sort_by: str, sort_order: str):
        order_agg = (
            select(
                Order.customer_id,
                func.count(Order.id).label("total_orders"),
                func.coalesce(func.avg(Order.total), 0).label("average_order_value"),
                func.max(Order.created_at).label("last_order_date"),
            )
            .where(*self._order_conditions(filters))
            .group_by(Order.customer_id)
            .subquery()
        )
        invoice_agg = (
            select(
                Invoice.customer_id,
                func.coalesce(func.sum(Invoice.total), 0).label("total_invoiced"),
                func.coalesce(func.sum(Invoice.balance_due), 0).label("outstanding_balance"),
            )
            .where(
                Invoice.business_id == self.business_id,
                Invoice.invoice_date >= self.window.start.date(),
                Invoice.invoice_date < self.window.end.date(),
                Invoice.status.in_(ACTIVE_INVOICE_STATUSES),
            )
            .group_by(Invoice.customer_id)
            .subquery()
        )
        payment_agg = (
            select(Payment.customer_id, func.coalesce(func.sum(Payment.amount), 0).label("total_paid"))
            .where(
                Payment.business_id == self.business_id,
                Payment.paid_at >= self.window.start,
                Payment.paid_at < self.window.end,
                Payment.status == PaymentRecordStatus.COMPLETED,
            )
            .group_by(Payment.customer_id)
            .subquery()
        )
        columns = {
            "value": func.coalesce(invoice_agg.c.total_invoiced, 0),
            "frequency": func.coalesce(order_agg.c.total_orders, 0),
            "outstanding": func.coalesce(invoice_agg.c.outstanding_balance, 0),
        }
        sort_column = columns[sort_by]
        order_by = sort_column.asc() if sort_order == "asc" else sort_column.desc()
        conditions = [Customer.business_id == self.business_id]
        if filters.customer_id is not None:
            conditions.append(Customer.id == filters.customer_id)
        query = (
            select(
                Customer.id.label("customer_id"), Customer.name.label("customer_name"), Customer.company,
                columns["frequency"].label("total_orders"),
                columns["value"].label("total_invoiced"),
                func.coalesce(payment_agg.c.total_paid, 0).label("total_paid"),
                columns["outstanding"].label("outstanding_balance"),
                func.coalesce(order_agg.c.average_order_value, 0).label("average_order_value"),
                order_agg.c.last_order_date,
            )
            .select_from(Customer)
            .outerjoin(order_agg, order_agg.c.customer_id == Customer.id)
            .outerjoin(invoice_agg, invoice_agg.c.customer_id == Customer.id)
            .outerjoin(payment_agg, payment_agg.c.customer_id == Customer.id)
            .where(*conditions)
        )
        total = self.db.execute(select(func.count()).select_from(query.subquery())).scalar_one()
        rows = self.db.execute(query.order_by(order_by, Customer.name).offset(offset).limit(limit)).mappings().all()
        return [dict(row) for row in rows], total

    def payments(self, filters: ReportFilters, *, offset: int, limit: int):
        conditions = [
            Payment.business_id == self.business_id,
            Payment.paid_at >= self.window.start,
            Payment.paid_at < self.window.end,
        ]
        if filters.payment_status is not None:
            conditions.append(Payment.status == filters.payment_status)
        if filters.payment_method is not None:
            conditions.append(Payment.method == filters.payment_method)
        if filters.customer_id is not None:
            conditions.append(Payment.customer_id == filters.customer_id)
        summary = self.db.execute(
            select(
                func.count(Payment.id).label("total_payments"),
                func.coalesce(func.sum(case((Payment.status == PaymentRecordStatus.COMPLETED, Payment.amount), else_=0)), 0).label("collected_amount"),
                func.coalesce(func.sum(case((Payment.status == PaymentRecordStatus.PENDING, Payment.amount), else_=0)), 0).label("pending_amount"),
                func.count(Payment.id).filter(Payment.status == PaymentRecordStatus.FAILED).label("failed_payments"),
                func.coalesce(func.sum(case((Payment.status == PaymentRecordStatus.REFUNDED, Payment.amount), else_=0)), 0).label("refunded_amount"),
            ).where(*conditions)
        ).mappings().one()
        methods = self.db.execute(
            select(Payment.method, func.count(Payment.id).label("payment_count"), func.sum(Payment.amount).label("amount"))
            .where(*conditions, Payment.status == PaymentRecordStatus.COMPLETED)
            .group_by(Payment.method)
            .order_by(func.sum(Payment.amount).desc())
        ).mappings().all()
        bucket = self._bucket(Payment.paid_at, filters.group.value).label("period")
        timeline = self.db.execute(
            select(bucket, func.sum(Payment.amount).label("collected"))
            .where(*conditions, Payment.status == PaymentRecordStatus.COMPLETED)
            .group_by(bucket)
            .order_by(bucket)
        ).mappings().all()
        detail_query = (
            select(
                Payment.id, Payment.order_id, Order.order_number, Payment.invoice_id,
                Customer.name.label("customer_name"), Payment.amount, Payment.method,
                Payment.status, Payment.reference_number, Payment.paid_at,
            )
            .join(Order, and_(Order.id == Payment.order_id, Order.business_id == self.business_id))
            .join(Customer, and_(Customer.id == Payment.customer_id, Customer.business_id == self.business_id))
            .where(*conditions)
        )
        total = self.db.execute(select(func.count()).select_from(detail_query.subquery())).scalar_one()
        rows = self.db.execute(detail_query.order_by(Payment.paid_at.desc()).offset(offset).limit(limit)).mappings().all()
        return {
            "summary": dict(summary), "methods": [dict(row) for row in methods],
            "timeline": [dict(row) for row in timeline], "items": [dict(row) for row in rows], "total": total,
        }

    @staticmethod
    def _effective_invoice_status():
        return case(
            (
                and_(
                    Invoice.status.in_([InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID]),
                    Invoice.due_date < date.today(),
                    Invoice.balance_due > 0,
                ),
                InvoiceStatus.OVERDUE.value,
            ),
            else_=cast(Invoice.status, String),
        )

    def invoices(self, filters: ReportFilters, *, offset: int, limit: int):
        conditions = [
            Invoice.business_id == self.business_id,
            Invoice.invoice_date >= self.window.start.date(),
            Invoice.invoice_date < self.window.end.date(),
        ]
        if filters.customer_id is not None:
            conditions.append(Invoice.customer_id == filters.customer_id)
        effective_status = self._effective_invoice_status()
        if filters.invoice_status is not None:
            conditions.append(effective_status == filters.invoice_status.value)
        summary = self.db.execute(
            select(
                func.count(Invoice.id).label("total_invoices"),
                *[
                    func.count(Invoice.id).filter(effective_status == status.value).label(status.value.lower())
                    for status in InvoiceStatus
                ],
                func.coalesce(func.sum(case((Invoice.status.in_(ACTIVE_INVOICE_STATUSES), Invoice.total), else_=0)), 0).label("total_invoiced"),
                func.coalesce(func.sum(case((Invoice.status.in_(ACTIVE_INVOICE_STATUSES), Invoice.amount_paid), else_=0)), 0).label("amount_paid"),
                func.coalesce(func.sum(case((Invoice.status.in_(ACTIVE_INVOICE_STATUSES), Invoice.balance_due), else_=0)), 0).label("outstanding"),
                func.coalesce(func.sum(case((effective_status == InvoiceStatus.OVERDUE.value, Invoice.balance_due), else_=0)), 0).label("overdue_amount"),
            ).where(*conditions)
        ).mappings().one()
        days_overdue = date.today() - Invoice.due_date
        aging = self.db.execute(
            select(
                func.coalesce(func.sum(case((Invoice.due_date >= date.today(), Invoice.balance_due), else_=0)), 0).label("current"),
                func.coalesce(func.sum(case((and_(days_overdue >= 1, days_overdue <= 30), Invoice.balance_due), else_=0)), 0).label("days_1_30"),
                func.coalesce(func.sum(case((and_(days_overdue >= 31, days_overdue <= 60), Invoice.balance_due), else_=0)), 0).label("days_31_60"),
                func.coalesce(func.sum(case((and_(days_overdue >= 61, days_overdue <= 90), Invoice.balance_due), else_=0)), 0).label("days_61_90"),
                func.coalesce(func.sum(case((days_overdue >= 91, Invoice.balance_due), else_=0)), 0).label("days_90_plus"),
            ).where(*conditions, Invoice.status.in_(ACTIVE_INVOICE_STATUSES), Invoice.balance_due > 0)
        ).mappings().one()
        detail_query = (
            select(
                Invoice.id, Invoice.invoice_number, Invoice.order_id, Order.order_number,
                Invoice.customer_id, Invoice.customer_name, effective_status.label("status"),
                Invoice.invoice_date, Invoice.due_date, Invoice.currency, Invoice.total,
                Invoice.amount_paid, Invoice.balance_due,
            )
            .join(Order, and_(Order.id == Invoice.order_id, Order.business_id == self.business_id))
            .where(*conditions)
        )
        total = self.db.execute(select(func.count()).select_from(detail_query.subquery())).scalar_one()
        rows = self.db.execute(detail_query.order_by(Invoice.invoice_date.desc()).offset(offset).limit(limit)).mappings().all()
        return {"summary": dict(summary), "aging": dict(aging), "items": [dict(row) for row in rows], "total": total}

    def overview(self, filters: ReportFilters) -> dict:
        sales = self.sales(filters)
        revenue = self.revenue(filters)
        inventory = self.inventory(filters, offset=0, limit=1)
        invoices = self.invoices(filters, offset=0, limit=1)
        customer_count = self.db.execute(
            select(func.count(Customer.id)).where(Customer.business_id == self.business_id)
        ).scalar_one()
        return {
            "sales": sales["summary"],
            "revenue": revenue["summary"],
            "inventory": inventory["summary"],
            "invoices": invoices["summary"],
            "customer_count": customer_count,
            "sales_timeline": sales["timeline"],
            "revenue_timeline": revenue["timeline"],
        }
