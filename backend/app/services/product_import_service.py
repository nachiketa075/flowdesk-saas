import csv
import io
import re
import uuid
from decimal import Decimal, InvalidOperation

import openpyxl
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import ValidationAppError
from app.models.category import Category
from app.models.product import Product, ProductStatus
from app.models.supplier import Supplier
from app.models.user import User
from app.schemas.product import ProductCreateRequest, ProductUpdateRequest
from app.schemas.product_import import ImportConfirmRow, ImportRow, ImportRowAction, ImportRowResult, ImportRowStatus
from app.services.product_service import ProductService

MAX_ROWS = 2000
MAX_FILE_BYTES = 5 * 1024 * 1024

# Common spreadsheet header aliases -> the real ProductCreateRequest field they mean.
FIELD_ALIASES: dict[str, list[str]] = {
    "sku": ["sku", "item code", "product code", "code"],
    "name": ["name", "product name", "item name"],
    "description": ["description", "desc"],
    "category": ["category", "category name"],
    "supplier": ["supplier", "supplier name", "vendor"],
    "cost_price": ["cost price", "cost", "purchase price"],
    "selling_price": ["selling price", "sale price", "price", "sell price"],
    "current_stock": ["initial stock", "qty", "quantity", "stock", "opening stock"],
    "minimum_stock": ["minimum stock", "min stock", "reorder level"],
    "unit": ["unit", "uom"],
    "status": ["status"],
}

_ALIAS_LOOKUP: dict[str, str] = {
    re.sub(r"[^a-z0-9]+", " ", alias.strip().lower()).strip(): field
    for field, aliases in FIELD_ALIASES.items()
    for alias in aliases
}


def _normalize(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", text.strip().lower()).strip()


def suggest_mapping(columns: list[str]) -> list[dict]:
    mapping = []
    for column in columns:
        normalized = _normalize(column)
        field = _ALIAS_LOOKUP.get(normalized)
        confidence = 100 if field else 0
        if field is None:
            for alias_norm, alias_field in _ALIAS_LOOKUP.items():
                if alias_norm and (alias_norm in normalized or normalized in alias_norm):
                    field, confidence = alias_field, 60
                    break
        mapping.append({"source_column": column, "mapped_field": field, "confidence": confidence})
    return mapping


class ProductImportService:
    """Parses a spreadsheet into candidate product rows and, on confirm, creates
    them through the exact same `ProductService` used by manual product creation
    -- so import never bypasses SKU rules, tenant/category/supplier validation,
    or audit logging."""

    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id

    def _existing_lookups(self) -> tuple[set[str], dict[str, uuid.UUID], dict[str, uuid.UUID]]:
        existing_skus = {
            sku.lower()
            for sku in self.db.execute(select(Product.sku).where(Product.business_id == self.business_id)).scalars()
        }
        categories = {
            name.lower(): cid
            for cid, name in self.db.execute(
                select(Category.id, Category.name).where(Category.business_id == self.business_id)
            ).all()
        }
        suppliers = {
            name.lower(): sid
            for sid, name in self.db.execute(
                select(Supplier.id, Supplier.name).where(Supplier.business_id == self.business_id)
            ).all()
        }
        return existing_skus, categories, suppliers

    def _read_spreadsheet(self, filename: str, content: bytes) -> tuple[list[str], list[dict]]:
        lower = filename.lower()
        if lower.endswith(".csv"):
            try:
                text = content.decode("utf-8-sig")
            except UnicodeDecodeError as exc:
                raise ValidationAppError("CSV file is not valid UTF-8 text") from exc
            all_rows = list(csv.reader(io.StringIO(text)))
            if not all_rows:
                raise ValidationAppError("The file is empty")
            columns = [c.strip() for c in all_rows[0]]
            data_rows = [
                dict(zip(columns, row)) for row in all_rows[1:] if any(cell.strip() for cell in row)
            ]
        elif lower.endswith(".xlsx"):
            try:
                workbook = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
            except Exception as exc:
                raise ValidationAppError("Could not read this Excel file") from exc
            sheet = workbook.active
            if sheet is None:
                raise ValidationAppError("The file is empty")
            rows_iter = sheet.iter_rows(values_only=True)
            header_row = next(rows_iter, None)
            if header_row is None:
                raise ValidationAppError("The file is empty")
            columns = [str(cell).strip() if cell is not None else "" for cell in header_row]
            data_rows = []
            for row in rows_iter:
                if row is None or all(cell is None or str(cell).strip() == "" for cell in row):
                    continue
                data_rows.append({columns[i]: row[i] for i in range(min(len(columns), len(row)))})
        else:
            raise ValidationAppError("Unsupported file type. Upload a .csv or .xlsx file")

        if not any(columns):
            raise ValidationAppError("No columns detected in the file")
        if len(data_rows) > MAX_ROWS:
            raise ValidationAppError(f"This file has more than {MAX_ROWS} rows. Split it into smaller files.")
        return columns, data_rows

    def preview_spreadsheet(self, filename: str, content: bytes) -> dict:
        if len(content) > MAX_FILE_BYTES:
            raise ValidationAppError("File is too large (5MB max)")
        columns, data_rows = self._read_spreadsheet(filename, content)
        mapping = suggest_mapping(columns)
        field_by_column = {m["source_column"]: m["mapped_field"] for m in mapping}
        existing_skus, categories, suppliers = self._existing_lookups()

        seen_skus: dict[str, int] = {}
        rows: list[ImportRow] = []
        for index, raw in enumerate(data_rows, start=1):
            values: dict[str, str] = {}
            for column, cell in raw.items():
                field = field_by_column.get(column)
                if field:
                    values[field] = "" if cell is None else str(cell).strip()
            rows.append(self._build_row(index, values, existing_skus, categories, suppliers, seen_skus))

        summary = {
            "total_rows": len(rows),
            "ready": sum(1 for r in rows if r.row_status == ImportRowStatus.READY),
            "needs_attention": sum(1 for r in rows if r.row_status == ImportRowStatus.NEEDS_ATTENTION),
            "duplicates": sum(1 for r in rows if r.is_duplicate),
        }
        return {"columns": columns, "mapping": mapping, "summary": summary, "rows": rows}

    def _build_row(
        self,
        row_number: int,
        values: dict[str, str],
        existing_skus: set[str],
        categories: dict[str, uuid.UUID],
        suppliers: dict[str, uuid.UUID],
        seen_skus: dict[str, int],
    ) -> ImportRow:
        errors: list[str] = []
        blocking = False
        sku = values.get("sku", "").strip()
        name = values.get("name", "").strip()
        if not sku:
            errors.append("SKU is required")
            blocking = True
        if not name:
            errors.append("Name is required")
            blocking = True

        cost_price, ok = self._parse_decimal(values.get("cost_price"), "Cost price", errors)
        blocking = blocking or not ok
        selling_price, ok = self._parse_decimal(values.get("selling_price"), "Selling price", errors)
        blocking = blocking or not ok
        current_stock = self._parse_int(values.get("current_stock"), "Initial stock", errors)
        minimum_stock = self._parse_int(values.get("minimum_stock"), "Minimum stock", errors)

        status_raw = values.get("status", "").strip().upper()
        status = ProductStatus.ACTIVE
        if status_raw:
            try:
                status = ProductStatus(status_raw)
            except ValueError:
                errors.append(f"Unrecognized status '{status_raw}' — defaulted to Active")

        category_name = values.get("category", "").strip()
        category_id = categories.get(category_name.lower()) if category_name else None
        if category_name and category_id is None:
            errors.append(f"Category '{category_name}' not found — will import with no category")

        supplier_name = values.get("supplier", "").strip()
        supplier_id = suppliers.get(supplier_name.lower()) if supplier_name else None
        if supplier_name and supplier_id is None:
            errors.append(f"Supplier '{supplier_name}' not found — will import with no supplier")

        is_duplicate = False
        if sku:
            key = sku.lower()
            if key in seen_skus:
                errors.append(f"Duplicate SKU also appears on row {seen_skus[key]}")
                is_duplicate = True
                blocking = True
            else:
                seen_skus[key] = row_number
                if key in existing_skus:
                    is_duplicate = True

        if blocking:
            row_status = ImportRowStatus.NEEDS_ATTENTION
        elif is_duplicate:
            row_status = ImportRowStatus.DUPLICATE
        else:
            row_status = ImportRowStatus.READY

        return ImportRow(
            row_number=row_number,
            sku=sku or None,
            name=name or None,
            description=values.get("description") or None,
            category_id=category_id,
            category_name=category_name or None,
            supplier_id=supplier_id,
            supplier_name=supplier_name or None,
            cost_price=str(cost_price) if cost_price is not None else None,
            selling_price=str(selling_price) if selling_price is not None else None,
            current_stock=current_stock,
            minimum_stock=minimum_stock,
            unit=values.get("unit") or "unit",
            status=status,
            row_status=row_status,
            errors=errors,
            is_duplicate=is_duplicate,
            existing_product_id=None,
            action=ImportRowAction.SKIP if is_duplicate else ImportRowAction.CREATE,
        )

    @staticmethod
    def _parse_decimal(raw: str | None, label: str, errors: list[str]) -> tuple[Decimal | None, bool]:
        if raw is None or raw == "":
            errors.append(f"{label} is required")
            return None, False
        cleaned = re.sub(r"[^0-9.\-]", "", raw)
        try:
            value = Decimal(cleaned) if cleaned else None
        except InvalidOperation:
            value = None
        if value is None:
            errors.append(f"{label} '{raw}' is not a valid number")
            return None, False
        if value < 0:
            errors.append(f"{label} must be 0 or more")
            return None, False
        return value, True

    @staticmethod
    def _parse_int(raw: str | None, label: str, errors: list[str]) -> int:
        if raw is None or raw == "":
            return 0
        cleaned = re.sub(r"[^0-9\-]", "", raw)
        try:
            value = int(cleaned) if cleaned else 0
        except ValueError:
            errors.append(f"{label} '{raw}' is not a valid whole number — defaulted to 0")
            return 0
        if value < 0:
            errors.append(f"{label} must be 0 or more — defaulted to 0")
            return 0
        return value

    def confirm(self, rows: list[ImportConfirmRow], actor: User) -> dict:
        results: list[ImportRowResult] = []
        created = updated = skipped = failed = 0
        service = ProductService(self.db, self.business_id)

        for row in rows:
            if row.action == ImportRowAction.SKIP:
                skipped += 1
                results.append(ImportRowResult(row_number=row.row_number, status="skipped"))
                continue
            try:
                if row.action == ImportRowAction.UPDATE:
                    if row.existing_product_id is None:
                        raise ValidationAppError("No existing product specified to update")
                    payload = ProductUpdateRequest(
                        name=row.name,
                        description=row.description,
                        category_id=row.category_id,
                        supplier_id=row.supplier_id,
                        cost_price=row.cost_price,
                        selling_price=row.selling_price,
                        minimum_stock=row.minimum_stock,
                        unit=row.unit,
                        status=row.status,
                    )
                    product = service.update(row.existing_product_id, payload, actor)
                    updated += 1
                    results.append(ImportRowResult(row_number=row.row_number, status="updated", product_id=product.id))
                else:
                    payload = ProductCreateRequest(
                        sku=row.sku or "",
                        name=row.name or "",
                        description=row.description,
                        category_id=row.category_id,
                        supplier_id=row.supplier_id,
                        cost_price=row.cost_price or "0",
                        selling_price=row.selling_price or "0",
                        current_stock=row.current_stock or 0,
                        minimum_stock=row.minimum_stock or 0,
                        unit=row.unit or "unit",
                        status=row.status or ProductStatus.ACTIVE,
                    )
                    product = service.create(payload, actor)
                    created += 1
                    results.append(ImportRowResult(row_number=row.row_number, status="created", product_id=product.id))
            except Exception as exc:  # noqa: BLE001 - one bad row must not sink the whole batch
                self.db.rollback()
                failed += 1
                message = getattr(exc, "message", None) or str(exc)
                results.append(ImportRowResult(row_number=row.row_number, status="failed", error=message))

        return {"created": created, "updated": updated, "skipped": skipped, "failed": failed, "results": results}
