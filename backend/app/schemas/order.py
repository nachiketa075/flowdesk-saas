import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field

from app.models.order import Order, OrderStatus, PaymentStatus


class OrderItemCreateRequest(BaseModel):
    product_id: uuid.UUID
    quantity: int = Field(gt=0)
    unit_price: Decimal | None = Field(default=None, ge=0, description="Defaults to the product's selling price")
    discount: Decimal = Field(default=Decimal(0), ge=0)
    tax: Decimal = Field(default=Decimal(0), ge=0)


class OrderCreateRequest(BaseModel):
    customer_id: uuid.UUID
    items: list[OrderItemCreateRequest] = Field(min_length=1)
    discount: Decimal = Field(default=Decimal(0), ge=0)
    tax: Decimal = Field(default=Decimal(0), ge=0)
    notes: str | None = Field(default=None, max_length=2000)


class OrderUpdateRequest(BaseModel):
    """Only permitted while the order is still PENDING -- see OrderService.update."""

    customer_id: uuid.UUID | None = None
    items: list[OrderItemCreateRequest] | None = Field(default=None, min_length=1)
    discount: Decimal | None = Field(default=None, ge=0)
    tax: Decimal | None = Field(default=None, ge=0)
    notes: str | None = Field(default=None, max_length=2000)


class OrderStatusUpdateRequest(BaseModel):
    status: OrderStatus


class OrderItemRead(BaseModel):
    id: uuid.UUID
    product_id: uuid.UUID
    product_name: str
    sku: str
    quantity: int
    unit_price: Decimal
    discount: Decimal
    tax: Decimal
    line_total: Decimal

    model_config = {"from_attributes": True}


class OrderRead(BaseModel):
    id: uuid.UUID
    order_number: str
    customer_id: uuid.UUID
    customer_name: str
    status: OrderStatus
    payment_status: PaymentStatus
    subtotal: Decimal
    discount: Decimal
    tax: Decimal
    total: Decimal
    amount_paid: Decimal
    notes: str | None
    items: list[OrderItemRead]
    created_at: datetime
    updated_at: datetime
    confirmed_at: datetime | None

    model_config = {"from_attributes": True}

    @classmethod
    def from_model(cls, order: Order, amount_paid: Decimal = Decimal(0)) -> "OrderRead":
        return cls(
            id=order.id,
            order_number=order.order_number,
            customer_id=order.customer_id,
            customer_name=order.customer.name,
            status=order.status,
            payment_status=order.payment_status,
            subtotal=order.subtotal,
            discount=order.discount,
            tax=order.tax,
            total=order.total,
            amount_paid=amount_paid,
            notes=order.notes,
            items=[
                OrderItemRead(
                    id=item.id,
                    product_id=item.product_id,
                    product_name=item.product.name,
                    sku=item.product.sku,
                    quantity=item.quantity,
                    unit_price=item.unit_price,
                    discount=item.discount,
                    tax=item.tax,
                    line_total=item.line_total,
                )
                for item in order.items
            ],
            created_at=order.created_at,
            updated_at=order.updated_at,
            confirmed_at=order.confirmed_at,
        )


class OrderSummary(BaseModel):
    """Lighter-weight shape for list views -- no line items."""

    id: uuid.UUID
    order_number: str
    customer_id: uuid.UUID
    customer_name: str
    status: OrderStatus
    payment_status: PaymentStatus
    total: Decimal
    created_at: datetime

    model_config = {"from_attributes": True}

    @classmethod
    def from_model(cls, order: Order) -> "OrderSummary":
        return cls(
            id=order.id,
            order_number=order.order_number,
            customer_id=order.customer_id,
            customer_name=order.customer.name,
            status=order.status,
            payment_status=order.payment_status,
            total=order.total,
            created_at=order.created_at,
        )
