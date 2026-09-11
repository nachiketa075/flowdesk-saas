import uuid
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, Field, model_validator

from app.models.invoice import Invoice, InvoiceStatus
from app.schemas.payment import PaymentRead


class InvoiceCreateRequest(BaseModel):
    order_id: uuid.UUID
    invoice_date: date | None = None
    due_date: date | None = None
    notes: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def validate_dates(self):
        if self.invoice_date and self.due_date and self.due_date < self.invoice_date:
            raise ValueError("due_date must be on or after invoice_date")
        return self


class InvoiceGenerateRequest(BaseModel):
    invoice_date: date | None = None
    due_date: date | None = None
    notes: str | None = Field(default=None, max_length=2000)

    def to_create(self, order_id: uuid.UUID) -> InvoiceCreateRequest:
        return InvoiceCreateRequest(order_id=order_id, **self.model_dump())


class InvoiceItemUpdateRequest(BaseModel):
    product_id: uuid.UUID | None = None
    item_name: str = Field(min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    quantity: int = Field(gt=0)
    unit_price: Decimal = Field(ge=0)
    discount: Decimal = Field(default=Decimal("0.00"), ge=0)
    tax: Decimal = Field(default=Decimal("0.00"), ge=0)


class InvoiceUpdateRequest(BaseModel):
    invoice_date: date | None = None
    due_date: date | None = None
    notes: str | None = Field(default=None, max_length=2000)
    items: list[InvoiceItemUpdateRequest] | None = Field(default=None, min_length=1)


class InvoiceItemRead(BaseModel):
    id: uuid.UUID
    product_id: uuid.UUID | None
    item_name: str
    description: str | None
    quantity: int
    unit_price: Decimal
    discount: Decimal
    tax: Decimal
    line_total: Decimal


class InvoiceSummary(BaseModel):
    id: uuid.UUID
    invoice_number: str
    order_id: uuid.UUID
    order_number: str
    customer_id: uuid.UUID
    customer_name: str
    status: InvoiceStatus
    invoice_date: date
    due_date: date
    currency: str
    total: Decimal
    amount_paid: Decimal
    balance_due: Decimal
    created_at: datetime

    @classmethod
    def from_model(cls, invoice: Invoice) -> "InvoiceSummary":
        status = invoice.status
        if status in {InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID} and invoice.due_date < date.today():
            status = InvoiceStatus.OVERDUE
        return cls(
            id=invoice.id,
            invoice_number=invoice.invoice_number,
            order_id=invoice.order_id,
            order_number=invoice.order.order_number,
            customer_id=invoice.customer_id,
            customer_name=invoice.customer_name,
            status=status,
            invoice_date=invoice.invoice_date,
            due_date=invoice.due_date,
            currency=invoice.currency,
            total=invoice.total,
            amount_paid=invoice.amount_paid,
            balance_due=invoice.balance_due,
            created_at=invoice.created_at,
        )


class InvoiceRead(InvoiceSummary):
    discount: Decimal
    tax: Decimal
    subtotal: Decimal
    notes: str | None
    issued_at: datetime | None
    cancelled_at: datetime | None
    created_by: uuid.UUID | None
    customer_email: str | None
    customer_phone: str | None
    customer_company: str | None
    customer_address: str | None
    customer_city: str | None
    customer_state: str | None
    customer_country: str | None
    business_name: str
    business_legal_name: str | None
    business_email: str | None
    business_phone: str | None
    business_address: str | None
    business_city: str | None
    business_state: str | None
    business_country: str | None
    business_tax_id: str | None
    items: list[InvoiceItemRead]
    payments: list[PaymentRead]
    updated_at: datetime

    @classmethod
    def from_model(cls, invoice: Invoice) -> "InvoiceRead":
        summary = InvoiceSummary.from_model(invoice).model_dump()
        return cls(
            **summary,
            subtotal=invoice.subtotal,
            discount=invoice.discount,
            tax=invoice.tax,
            notes=invoice.notes,
            issued_at=invoice.issued_at,
            cancelled_at=invoice.cancelled_at,
            created_by=invoice.created_by,
            customer_email=invoice.customer_email,
            customer_phone=invoice.customer_phone,
            customer_company=invoice.customer_company,
            customer_address=invoice.customer_address,
            customer_city=invoice.customer_city,
            customer_state=invoice.customer_state,
            customer_country=invoice.customer_country,
            business_name=invoice.business_name,
            business_legal_name=invoice.business_legal_name,
            business_email=invoice.business_email,
            business_phone=invoice.business_phone,
            business_address=invoice.business_address,
            business_city=invoice.business_city,
            business_state=invoice.business_state,
            business_country=invoice.business_country,
            business_tax_id=invoice.business_tax_id,
            items=[
                InvoiceItemRead(
                    id=item.id,
                    product_id=item.product_id,
                    item_name=item.item_name,
                    description=item.description,
                    quantity=item.quantity,
                    unit_price=item.unit_price,
                    discount=item.discount,
                    tax=item.tax,
                    line_total=item.line_total,
                )
                for item in invoice.items
            ],
            payments=[PaymentRead.from_model(payment) for payment in invoice.payments],
            updated_at=invoice.updated_at,
        )
