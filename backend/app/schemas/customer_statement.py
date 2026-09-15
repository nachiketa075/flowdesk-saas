import uuid
from datetime import datetime
from decimal import Decimal
from enum import StrEnum

from pydantic import BaseModel


class StatementRowType(StrEnum):
    INVOICE_ISSUED = "INVOICE_ISSUED"
    PAYMENT_RECEIVED = "PAYMENT_RECEIVED"
    PAYMENT_REFUNDED = "PAYMENT_REFUNDED"


class CustomerStatementBusiness(BaseModel):
    name: str
    legal_name: str | None
    address: str | None
    city: str | None
    state: str | None
    country: str | None
    postal_code: str | None
    tax_id: str | None

    model_config = {"from_attributes": True}


class CustomerStatementCustomer(BaseModel):
    id: uuid.UUID
    name: str
    email: str | None
    phone: str | None
    address: str | None
    city: str | None
    state: str | None
    country: str | None

    model_config = {"from_attributes": True}


class CustomerStatementSummary(BaseModel):
    total_invoiced: Decimal
    total_paid: Decimal
    outstanding_balance: Decimal
    currency: str


class CustomerStatementRow(BaseModel):
    date: datetime
    type: StatementRowType
    reference: str
    description: str
    debit: Decimal
    credit: Decimal
    balance: Decimal
    invoice_id: uuid.UUID | None
    order_id: uuid.UUID | None


class CustomerStatementResponse(BaseModel):
    business: CustomerStatementBusiness
    customer: CustomerStatementCustomer
    summary: CustomerStatementSummary
    generated_at: datetime
    rows: list[CustomerStatementRow]
