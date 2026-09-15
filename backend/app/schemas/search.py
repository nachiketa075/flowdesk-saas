import uuid
from decimal import Decimal
from enum import StrEnum

from pydantic import BaseModel


class SearchResultType(StrEnum):
    CUSTOMER = "customer"
    PRODUCT = "product"
    ORDER = "order"
    INVOICE = "invoice"
    SUPPLIER = "supplier"
    QUOTATION = "quotation"
    EXPENSE = "expense"
    PURCHASE_ORDER = "purchase_order"


class SearchResultItem(BaseModel):
    id: uuid.UUID
    type: SearchResultType
    label: str
    secondary: str | None
    amount: Decimal | None = None
    currency: str | None = None


class SearchResponse(BaseModel):
    customers: list[SearchResultItem]
    products: list[SearchResultItem]
    orders: list[SearchResultItem]
    invoices: list[SearchResultItem]
    suppliers: list[SearchResultItem]
    quotations: list[SearchResultItem]
    expenses: list[SearchResultItem]
    purchase_orders: list[SearchResultItem]
