import uuid
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, Field, model_validator

from app.models.purchase_order import PurchaseOrder, PurchaseOrderStatus


class PurchaseOrderItemCreateRequest(BaseModel):
    product_id: uuid.UUID
    quantity_ordered: int = Field(gt=0)
    unit_cost: Decimal | None = Field(default=None, ge=0, description="Defaults to the product's cost price")


class PurchaseOrderCreateRequest(BaseModel):
    supplier_id: uuid.UUID
    items: list[PurchaseOrderItemCreateRequest] = Field(min_length=1)
    order_date: date | None = None
    expected_delivery_date: date | None = None
    discount: Decimal = Field(default=Decimal(0), ge=0)
    tax: Decimal = Field(default=Decimal(0), ge=0)
    notes: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def validate_dates(self):
        if self.order_date and self.expected_delivery_date and self.expected_delivery_date < self.order_date:
            raise ValueError("expected_delivery_date must be on or after order_date")
        return self


class PurchaseOrderUpdateRequest(BaseModel):
    """Only permitted while the purchase order is still DRAFT -- see
    PurchaseOrderService.update_purchase_order."""

    supplier_id: uuid.UUID | None = None
    items: list[PurchaseOrderItemCreateRequest] | None = Field(default=None, min_length=1)
    order_date: date | None = None
    expected_delivery_date: date | None = None
    discount: Decimal | None = Field(default=None, ge=0)
    tax: Decimal | None = Field(default=None, ge=0)
    notes: str | None = Field(default=None, max_length=2000)


class ReceiveGoodsLineRequest(BaseModel):
    item_id: uuid.UUID
    quantity: int = Field(gt=0)


class ReceiveGoodsRequest(BaseModel):
    items: list[ReceiveGoodsLineRequest] = Field(min_length=1)


class PurchaseOrderItemRead(BaseModel):
    id: uuid.UUID
    product_id: uuid.UUID | None
    product_name: str
    sku: str
    quantity_ordered: int
    quantity_received: int
    unit_cost: Decimal
    line_total: Decimal

    model_config = {"from_attributes": True}


class PurchaseOrderRead(BaseModel):
    id: uuid.UUID
    purchase_order_number: str
    supplier_id: uuid.UUID
    supplier_name: str
    status: PurchaseOrderStatus
    order_date: date
    expected_delivery_date: date | None
    subtotal: Decimal
    discount: Decimal
    tax: Decimal
    total: Decimal
    currency: str
    notes: str | None
    items: list[PurchaseOrderItemRead]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}

    @classmethod
    def from_model(cls, po: PurchaseOrder) -> "PurchaseOrderRead":
        return cls(
            id=po.id,
            purchase_order_number=po.purchase_order_number,
            supplier_id=po.supplier_id,
            supplier_name=po.supplier.name,
            status=po.status,
            order_date=po.order_date,
            expected_delivery_date=po.expected_delivery_date,
            subtotal=po.subtotal,
            discount=po.discount,
            tax=po.tax,
            total=po.total,
            currency=po.currency,
            notes=po.notes,
            items=[PurchaseOrderItemRead.model_validate(item) for item in po.items],
            created_at=po.created_at,
            updated_at=po.updated_at,
        )


class PurchaseOrderSummary(BaseModel):
    """Lighter-weight shape for list views -- no line items."""

    id: uuid.UUID
    purchase_order_number: str
    supplier_id: uuid.UUID
    supplier_name: str
    status: PurchaseOrderStatus
    order_date: date
    expected_delivery_date: date | None
    total: Decimal
    currency: str
    created_at: datetime

    model_config = {"from_attributes": True}

    @classmethod
    def from_model(cls, po: PurchaseOrder) -> "PurchaseOrderSummary":
        return cls(
            id=po.id,
            purchase_order_number=po.purchase_order_number,
            supplier_id=po.supplier_id,
            supplier_name=po.supplier.name,
            status=po.status,
            order_date=po.order_date,
            expected_delivery_date=po.expected_delivery_date,
            total=po.total,
            currency=po.currency,
            created_at=po.created_at,
        )
