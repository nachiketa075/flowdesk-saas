import csv
import uuid
from decimal import Decimal
from io import StringIO

from sqlalchemy.orm import Session

from app.models.business import Business
from app.repositories.report_repository import ReportRepository
from app.schemas.report import ReportFilters, ReportName
from app.utils.date_ranges import DateRange, resolve_date_range


EXPORT_LIMIT = 50_000
MONEY_FIELDS = {
    "gross_sales", "discounts", "taxes", "net_sales", "average_order_value",
    "total_invoiced", "total_collected", "collected", "outstanding", "refunds",
    "refunded", "net_collected", "average_payment", "inventory_value",
    "total_paid", "outstanding_balance", "collected_amount", "pending_amount",
    "refunded_amount", "total", "amount", "amount_paid", "balance_due",
    "overdue_amount", "current", "days_1_30", "days_31_60", "days_61_90",
    "days_90_plus", "current_period", "previous_period",
}

# (comparison key, overview section, field within that section's summary)
COMPARISON_METRICS = [
    ("orders", "sales", "order_count"),
    ("net_sales", "sales", "net_sales"),
    ("total_invoiced", "revenue", "total_invoiced"),
    ("total_collected", "revenue", "total_collected"),
    ("outstanding", "revenue", "outstanding"),
    ("net_collected", "revenue", "net_collected"),
]


class ReportService:
    def __init__(self, db: Session, business_id: uuid.UUID, filters: ReportFilters):
        self.db = db
        self.business_id = business_id
        self.filters = filters
        self.window = resolve_date_range(filters.preset, filters.start_date, filters.end_date)
        self.repo = ReportRepository(db, business_id, self.window)
        self.currency = db.get(Business, business_id).currency

    @staticmethod
    def _comparison_metric(current, previous) -> dict:
        """`change_percent` is None whenever the previous period was zero,
        so callers never have to render Infinity% or NaN%."""
        change_percent = None
        if previous:
            change_percent = round(float((Decimal(current) - Decimal(previous)) / Decimal(previous) * 100), 2)
        return {"current_period": current, "previous_period": previous, "change_percent": change_percent}

    def overview_payload(self, filters: ReportFilters) -> dict:
        data = self.repo.overview(filters)
        previous_window = DateRange(
            start=self.window.previous_start, end=self.window.previous_end,
            previous_start=self.window.previous_start, previous_end=self.window.previous_end,
        )
        previous_repo = ReportRepository(self.db, self.business_id, previous_window)
        previous = {"sales": previous_repo.sales(filters)["summary"], "revenue": previous_repo.revenue(filters)["summary"]}
        data["comparison"] = {
            key: self._comparison_metric(data[section][field], previous[section][field])
            for key, section, field in COMPARISON_METRICS
        }
        return data

    def metadata(self) -> dict:
        return {
            "timezone": "UTC",
            "start": self.window.start.isoformat(),
            "end_exclusive": self.window.end.isoformat(),
            "preset": self.filters.preset.value,
            "group": self.filters.group.value,
            "currency": self.currency,
        }

    @classmethod
    def serialize(cls, value, field: str | None = None):
        """Preserve NUMERIC precision in JSON, matching the rest of the API."""
        if isinstance(value, Decimal):
            return str(value) if field in MONEY_FIELDS else int(value)
        if isinstance(value, dict):
            return {key: cls.serialize(item, key) for key, item in value.items()}
        if isinstance(value, (list, tuple)):
            return [cls.serialize(item, field) for item in value]
        return value

    @staticmethod
    def _safe_cell(value):
        if value is None:
            return ""
        text = str(value)
        if text.startswith(("=", "+", "-", "@")):
            return f"'{text}"
        return text

    def export_csv(self, report: ReportName) -> tuple[str, str]:
        if report == ReportName.SALES:
            rows = self.repo.sales(self.filters, offset=0, limit=EXPORT_LIMIT, include_items=True)["items"]
            columns = ["order_number", "order_date", "customer_name", "status", "gross_sales", "discounts", "taxes", "net_sales"]
        elif report == ReportName.PRODUCTS:
            rows, _ = self.repo.product_performance(
                self.filters, offset=0, limit=EXPORT_LIMIT, sort_by="revenue", sort_order="desc"
            )
            columns = ["product_name", "sku", "category_name", "supplier_name", "units_sold", "gross_sales", "discounts", "net_sales", "order_count", "current_stock"]
        elif report == ReportName.INVENTORY:
            rows = self.repo.inventory(self.filters, offset=0, limit=EXPORT_LIMIT)["items"]
            columns = ["product_name", "sku", "category_name", "supplier_name", "current_stock", "minimum_stock", "inventory_status", "movement_count", "stock_in", "stock_out", "inventory_value"]
        elif report == ReportName.CUSTOMERS:
            rows, _ = self.repo.customers(
                self.filters, offset=0, limit=EXPORT_LIMIT, sort_by="value", sort_order="desc"
            )
            columns = ["customer_name", "company", "total_orders", "total_invoiced", "total_paid", "outstanding_balance", "average_order_value", "last_order_date"]
        elif report == ReportName.PAYMENTS:
            rows = self.repo.payments(self.filters, offset=0, limit=EXPORT_LIMIT)["items"]
            columns = ["order_number", "invoice_id", "customer_name", "amount", "method", "status", "reference_number", "paid_at"]
        else:
            rows = self.repo.invoices(self.filters, offset=0, limit=EXPORT_LIMIT)["items"]
            columns = ["invoice_number", "order_number", "customer_name", "status", "invoice_date", "due_date", "currency", "total", "amount_paid", "balance_due"]

        output = StringIO(newline="")
        writer = csv.DictWriter(output, fieldnames=columns, extrasaction="ignore")
        writer.writeheader()
        for row in rows:
            writer.writerow({column: self._safe_cell(row.get(column)) for column in columns})
        return f"businessos-{report.value}-{self.window.start.date()}-{(self.window.end.date())}.csv", output.getvalue()
