import uuid
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, Field, model_validator

from app.models.quotation import Quotation, QuotationStatus


class QuotationItemCreateRequest(BaseModel):
    product_id: uuid.UUID
    quantity: int = Field(gt=0)
    unit_price: Decimal | None = Field(default=None, ge=0, description="Defaults to the product's selling price")
    discount: Decimal = Field(default=Decimal(0), ge=0)
    tax: Decimal = Field(default=Decimal(0), ge=0)


class QuotationCreateRequest(BaseModel):
    customer_id: uuid.UUID
    items: list[QuotationItemCreateRequest] = Field(min_length=1)
    issue_date: date | None = None
    valid_until: date | None = None
    discount: Decimal = Field(default=Decimal(0), ge=0)
    tax: Decimal = Field(default=Decimal(0), ge=0)
    notes: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def validate_dates(self):
        if self.issue_date and self.valid_until and self.valid_until < self.issue_date:
            raise ValueError("valid_until must be on or after issue_date")
        return self


class QuotationUpdateRequest(BaseModel):
    """Only permitted while the quotation is still DRAFT -- see QuotationService.update."""

    customer_id: uuid.UUID | None = None
    items: list[QuotationItemCreateRequest] | None = Field(default=None, min_length=1)
    issue_date: date | None = None
    valid_until: date | None = None
    discount: Decimal | None = Field(default=None, ge=0)
    tax: Decimal | None = Field(default=None, ge=0)
    notes: str | None = Field(default=None, max_length=2000)


class QuotationStatusUpdateRequest(BaseModel):
    status: QuotationStatus


class QuotationItemRead(BaseModel):
    id: uuid.UUID
    product_id: uuid.UUID | None
    product_name: str
    sku: str
    quantity: int
    unit_price: Decimal
    discount: Decimal
    tax: Decimal
    line_total: Decimal

    model_config = {"from_attributes": True}


class QuotationRead(BaseModel):
    id: uuid.UUID
    quotation_number: str
    customer_id: uuid.UUID
    customer_name: str
    status: QuotationStatus
    issue_date: date
    valid_until: date
    subtotal: Decimal
    discount: Decimal
    tax: Decimal
    total: Decimal
    currency: str
    notes: str | None
    converted_order_id: uuid.UUID | None
    items: list[QuotationItemRead]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}

    @classmethod
    def from_model(cls, quotation: Quotation) -> "QuotationRead":
        return cls(
            id=quotation.id,
            quotation_number=quotation.quotation_number,
            customer_id=quotation.customer_id,
            customer_name=quotation.customer.name,
            status=quotation.status,
            issue_date=quotation.issue_date,
            valid_until=quotation.valid_until,
            subtotal=quotation.subtotal,
            discount=quotation.discount,
            tax=quotation.tax,
            total=quotation.total,
            currency=quotation.currency,
            notes=quotation.notes,
            converted_order_id=quotation.converted_order_id,
            items=[QuotationItemRead.model_validate(item) for item in quotation.items],
            created_at=quotation.created_at,
            updated_at=quotation.updated_at,
        )


class QuotationSummary(BaseModel):
    """Lighter-weight shape for list views -- no line items."""

    id: uuid.UUID
    quotation_number: str
    customer_id: uuid.UUID
    customer_name: str
    status: QuotationStatus
    issue_date: date
    valid_until: date
    total: Decimal
    currency: str
    created_at: datetime

    model_config = {"from_attributes": True}

    @classmethod
    def from_model(cls, quotation: Quotation) -> "QuotationSummary":
        return cls(
            id=quotation.id,
            quotation_number=quotation.quotation_number,
            customer_id=quotation.customer_id,
            customer_name=quotation.customer.name,
            status=quotation.status,
            issue_date=quotation.issue_date,
            valid_until=quotation.valid_until,
            total=quotation.total,
            currency=quotation.currency,
            created_at=quotation.created_at,
        )
