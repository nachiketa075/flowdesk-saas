import uuid
from enum import StrEnum

from pydantic import BaseModel, Field

from app.models.product import ProductStatus


class ImportRowStatus(StrEnum):
    READY = "ready"
    NEEDS_ATTENTION = "needs_attention"
    DUPLICATE = "duplicate"


class ImportRowAction(StrEnum):
    CREATE = "create"
    UPDATE = "update"
    SKIP = "skip"


class ColumnMapping(BaseModel):
    source_column: str
    mapped_field: str | None
    confidence: int


class ImportRow(BaseModel):
    """One candidate product, from either a spreadsheet row or an OCR'd receipt
    line. `confidence` is only populated for receipt-derived rows (0-100 per
    field); spreadsheet rows are either correctly parsed or flagged in `errors`."""

    row_number: int
    sku: str | None = None
    name: str | None = None
    description: str | None = None
    category_id: uuid.UUID | None = None
    category_name: str | None = None
    supplier_id: uuid.UUID | None = None
    supplier_name: str | None = None
    cost_price: str | None = None
    selling_price: str | None = None
    current_stock: int | None = None
    minimum_stock: int | None = None
    unit: str | None = None
    status: ProductStatus | None = None
    row_status: ImportRowStatus
    errors: list[str] = Field(default_factory=list)
    is_duplicate: bool = False
    existing_product_id: uuid.UUID | None = None
    action: ImportRowAction = ImportRowAction.CREATE
    confidence: dict[str, int] | None = None


class SpreadsheetPreviewResponse(BaseModel):
    columns: list[str]
    mapping: list[ColumnMapping]
    summary: dict[str, int]
    rows: list[ImportRow]


class ReceiptPreviewResponse(BaseModel):
    rows: list[ImportRow]
    warnings: list[str] = Field(default_factory=list)


class ImportConfirmRow(BaseModel):
    row_number: int
    sku: str | None = None
    name: str | None = None
    description: str | None = None
    category_id: uuid.UUID | None = None
    supplier_id: uuid.UUID | None = None
    cost_price: str | None = None
    selling_price: str | None = None
    current_stock: int | None = None
    minimum_stock: int | None = None
    unit: str | None = None
    status: ProductStatus | None = None
    action: ImportRowAction = ImportRowAction.CREATE
    existing_product_id: uuid.UUID | None = None


class ImportConfirmRequest(BaseModel):
    rows: list[ImportConfirmRow] = Field(min_length=1, max_length=2000)


class ImportRowResult(BaseModel):
    row_number: int
    status: str
    product_id: uuid.UUID | None = None
    error: str | None = None


class ImportConfirmResponse(BaseModel):
    created: int
    updated: int
    skipped: int
    failed: int
    results: list[ImportRowResult]
