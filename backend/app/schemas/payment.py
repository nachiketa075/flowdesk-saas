import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field

from app.models.payment import Payment, PaymentMethod, PaymentRecordStatus


class PaymentCreateRequest(BaseModel):
    order_id: uuid.UUID
    amount: Decimal = Field(gt=0)
    method: PaymentMethod
    status: PaymentRecordStatus = PaymentRecordStatus.COMPLETED
    reference_number: str | None = Field(default=None, max_length=100)


class PaymentUpdateRequest(BaseModel):
    status: PaymentRecordStatus | None = None
    reference_number: str | None = Field(default=None, max_length=100)


class PaymentRead(BaseModel):
    id: uuid.UUID
    invoice_id: uuid.UUID | None
    order_id: uuid.UUID
    order_number: str
    customer_id: uuid.UUID
    customer_name: str
    amount: Decimal
    method: PaymentMethod
    status: PaymentRecordStatus
    reference_number: str | None
    paid_at: datetime
    created_at: datetime

    model_config = {"from_attributes": True}

    @classmethod
    def from_model(cls, payment: Payment) -> "PaymentRead":
        return cls(
            id=payment.id,
            invoice_id=payment.invoice_id,
            order_id=payment.order_id,
            order_number=payment.order.order_number,
            customer_id=payment.customer_id,
            customer_name=payment.customer.name,
            amount=payment.amount,
            method=payment.method,
            status=payment.status,
            reference_number=payment.reference_number,
            paid_at=payment.paid_at,
            created_at=payment.created_at,
        )
