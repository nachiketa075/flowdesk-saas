import uuid
from datetime import date
from enum import StrEnum

from pydantic import BaseModel

from app.models.order import OrderStatus
from app.models.invoice import InvoiceStatus
from app.models.payment import PaymentMethod, PaymentRecordStatus
from app.utils.date_ranges import DateRangePreset


class ReportGroup(StrEnum):
    DAILY = "daily"
    WEEKLY = "weekly"
    MONTHLY = "monthly"


class ReportName(StrEnum):
    SALES = "sales"
    PRODUCTS = "products"
    INVENTORY = "inventory"
    CUSTOMERS = "customers"
    PAYMENTS = "payments"
    INVOICES = "invoices"


class ReportFilters(BaseModel):
    preset: DateRangePreset = DateRangePreset.LAST_30_DAYS
    start_date: date | None = None
    end_date: date | None = None
    group: ReportGroup = ReportGroup.DAILY
    order_status: OrderStatus | None = None
    customer_id: uuid.UUID | None = None
    product_id: uuid.UUID | None = None
    category_id: uuid.UUID | None = None
    supplier_id: uuid.UUID | None = None
    payment_status: PaymentRecordStatus | None = None
    payment_method: PaymentMethod | None = None
    invoice_status: InvoiceStatus | None = None
