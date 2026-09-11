import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field

from app.models.product import Product, ProductStatus


class ProductCreateRequest(BaseModel):
    sku: str = Field(min_length=1, max_length=100)
    name: str = Field(min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    category_id: uuid.UUID | None = None
    supplier_id: uuid.UUID | None = None
    cost_price: Decimal = Field(ge=0)
    selling_price: Decimal = Field(ge=0)
    current_stock: int = Field(ge=0, default=0)
    minimum_stock: int = Field(ge=0, default=0)
    unit: str = Field(default="unit", max_length=30)
    status: ProductStatus = ProductStatus.ACTIVE


class ProductUpdateRequest(BaseModel):
    sku: str | None = Field(default=None, min_length=1, max_length=100)
    name: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    category_id: uuid.UUID | None = None
    supplier_id: uuid.UUID | None = None
    cost_price: Decimal | None = Field(default=None, ge=0)
    selling_price: Decimal | None = Field(default=None, ge=0)
    minimum_stock: int | None = Field(default=None, ge=0)
    unit: str | None = Field(default=None, max_length=30)
    status: ProductStatus | None = None


class ProductRead(BaseModel):
    id: uuid.UUID
    sku: str
    name: str
    description: str | None
    category_id: uuid.UUID | None
    category_name: str | None
    supplier_id: uuid.UUID | None
    supplier_name: str | None
    cost_price: Decimal
    selling_price: Decimal
    current_stock: int
    minimum_stock: int
    unit: str
    status: ProductStatus
    is_low_stock: bool
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_model(cls, product: Product) -> "ProductRead":
        return cls(
            id=product.id,
            sku=product.sku,
            name=product.name,
            description=product.description,
            category_id=product.category_id,
            category_name=product.category.name if product.category else None,
            supplier_id=product.supplier_id,
            supplier_name=product.supplier.name if product.supplier else None,
            cost_price=product.cost_price,
            selling_price=product.selling_price,
            current_stock=product.current_stock,
            minimum_stock=product.minimum_stock,
            unit=product.unit,
            status=product.status,
            is_low_stock=product.current_stock <= product.minimum_stock,
            created_at=product.created_at,
            updated_at=product.updated_at,
        )
