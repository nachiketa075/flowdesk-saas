import uuid

from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.responses import success
from app.models.user import User
from app.schemas.product_import import (
    ImportConfirmRequest,
    ImportConfirmResponse,
    ReceiptPreviewResponse,
    SpreadsheetPreviewResponse,
)
from app.services.product_import_service import ProductImportService
from app.services.receipt_ocr_service import ReceiptOcrService

# Importing products is just an alternate way of creating them, so it reuses
# the existing `products:create` permission rather than introducing a new one.
router = APIRouter(prefix="/products/import", tags=["product-imports"])


@router.post("/spreadsheet/preview")
async def preview_spreadsheet(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("products:create")),
):
    content = await file.read()
    result = ProductImportService(db, business_id).preview_spreadsheet(file.filename or "", content)
    return success(data=SpreadsheetPreviewResponse(**result).model_dump(mode="json"))


@router.post("/receipt/preview")
async def preview_receipt(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("products:create")),
):
    content = await file.read()
    service = ReceiptOcrService()
    service.validate_image(file.filename or "", content)
    result = service.extract(content)
    return success(data=ReceiptPreviewResponse(**result).model_dump(mode="json"))


@router.post("/confirm")
def confirm_import(
    payload: ImportConfirmRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("products:create")),
):
    result = ProductImportService(db, business_id).confirm(payload.rows, actor)
    return success(data=ImportConfirmResponse(**result).model_dump(mode="json"))
