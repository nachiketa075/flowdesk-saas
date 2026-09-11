"""Receipt -> candidate product extraction.

OpenCV is used only for image preprocessing (grayscale, denoise, contrast,
threshold) -- it is NOT the OCR engine. Text recognition is Tesseract via
pytesseract (Apache License 2.0), chosen over EasyOCR/PaddleOCR for this
Docker/Debian-slim backend because it installs as a small system package
(`tesseract-ocr`, ~15MB) with no GPU-framework dependency, rather than the
multi-hundred-MB PyTorch/PaddlePaddle downloads the alternatives require.

Tesseract is fundamentally tuned for printed text. It has some tolerance for
neat print-like handwriting but is NOT a handwriting-recognition model, so
accuracy on genuine cursive/handwritten receipts will often be poor. That is
why every extracted field carries a confidence score and low-confidence
fields are flagged for mandatory human review -- nothing here is trusted
enough to write to the database on its own.
"""

import io
import re

import cv2
import numpy as np
import pytesseract
from PIL import Image, UnidentifiedImageError

from app.core.exceptions import ValidationAppError
from app.schemas.product_import import ImportRow, ImportRowAction, ImportRowStatus

MAX_IMAGE_BYTES = 8 * 1024 * 1024
LOW_CONFIDENCE_THRESHOLD = 80
ALLOWED_EXTENSIONS = (".jpg", ".jpeg", ".png")
ALLOWED_PIL_FORMATS = {"JPEG", "PNG"}
_PRICE_PATTERN = re.compile(r"^[₹$]?\s?(\d[\d,]*\.?\d{0,2})$")
_QTY_PATTERN = re.compile(r"^\d{1,4}$")


def preprocess(image_bytes: bytes) -> np.ndarray:
    """Grayscale -> denoise -> contrast (CLAHE) -> adaptive threshold."""
    array = np.frombuffer(image_bytes, dtype=np.uint8)
    image = cv2.imdecode(array, cv2.IMREAD_COLOR)
    if image is None:
        raise ValidationAppError("Could not read this image")
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    denoised = cv2.fastNlMeansDenoising(gray, h=10)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    contrasted = clahe.apply(denoised)
    _, threshold = cv2.threshold(contrasted, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    return threshold


class OcrEngine:
    """Thin seam around pytesseract so tests can substitute a deterministic
    fake instead of depending on the real Tesseract binary being installed
    and producing consistent output across environments."""

    def read(self, image: np.ndarray) -> dict:
        return pytesseract.image_to_data(image, output_type=pytesseract.Output.DICT)


class ReceiptOcrService:
    def __init__(self, ocr_engine: OcrEngine | None = None):
        self.ocr_engine = ocr_engine or OcrEngine()

    def validate_image(self, filename: str, content: bytes) -> None:
        if len(content) > MAX_IMAGE_BYTES:
            raise ValidationAppError("Image is too large (8MB max)")
        if not filename.lower().endswith(ALLOWED_EXTENSIONS):
            raise ValidationAppError("Unsupported image type. Upload a .jpg, .jpeg, or .png file")
        try:
            with Image.open(io.BytesIO(content)) as img:
                img.verify()
                format_name = img.format
        except (UnidentifiedImageError, OSError) as exc:
            raise ValidationAppError("This file is not a readable image") from exc
        if format_name not in ALLOWED_PIL_FORMATS:
            raise ValidationAppError("Unsupported image type. Upload a .jpg, .jpeg, or .png file")

    def extract(self, content: bytes) -> dict:
        preprocessed = preprocess(content)
        data = self.ocr_engine.read(preprocessed)
        lines = self._group_lines(data)
        rows = [self._line_to_row(index, line) for index, line in enumerate(lines, start=1)]
        warnings: list[str] = []
        if not rows:
            warnings.append("No product lines could be detected. Try a clearer photo or enter products manually.")
        return {"rows": rows, "warnings": warnings}

    @staticmethod
    def _group_lines(data: dict) -> list[list[dict]]:
        words: list[dict] = []
        count = len(data.get("text", []))
        for i in range(count):
            text = (data["text"][i] or "").strip()
            if not text:
                continue
            try:
                conf = float(data["conf"][i])
            except (TypeError, ValueError):
                conf = -1
            if conf < 0:
                continue
            words.append(
                {
                    "text": text,
                    "conf": conf,
                    "line_key": (data["block_num"][i], data["par_num"][i], data["line_num"][i]),
                }
            )
        lines: dict[tuple, list[dict]] = {}
        for word in words:
            lines.setdefault(word["line_key"], []).append(word)
        return [lines[key] for key in sorted(lines.keys())]

    def _line_to_row(self, index: int, line: list[dict]) -> ImportRow:
        remaining = list(line)
        price_value = None
        price_conf = None

        for word in reversed(remaining):
            match = _PRICE_PATTERN.match(word["text"])
            if match:
                price_value = match.group(1).replace(",", "")
                price_conf = round(word["conf"])
                remaining = [w for w in remaining if w is not word]
                break

        # Itemized receipts typically read "<name...> <qty> <price>" left to
        # right, so once the trailing price is removed the quantity (if any)
        # is the token immediately before it -- i.e. now the last remaining one.
        qty_value = None
        qty_conf = None
        if remaining and _QTY_PATTERN.match(remaining[-1]["text"]):
            qty_value = int(remaining[-1]["text"])
            qty_conf = round(remaining[-1]["conf"])
            remaining = remaining[:-1]

        name_text = " ".join(w["text"] for w in remaining).strip(" -.:")
        name_conf = round(sum(w["conf"] for w in remaining) / len(remaining)) if remaining else 0

        confidence: dict[str, int] = {"name": name_conf}
        errors: list[str] = []
        if not name_text or name_conf < LOW_CONFIDENCE_THRESHOLD:
            errors.append("Product name needs review")
        if price_value is not None:
            confidence["selling_price"] = price_conf
            if price_conf < LOW_CONFIDENCE_THRESHOLD:
                errors.append("Selling price needs review")
        else:
            errors.append("Selling price could not be read — enter it manually")
        if qty_value is not None:
            confidence["current_stock"] = qty_conf
            if qty_conf < LOW_CONFIDENCE_THRESHOLD:
                errors.append("Quantity needs review")

        row_status = ImportRowStatus.READY if name_text and not errors else ImportRowStatus.NEEDS_ATTENTION
        return ImportRow(
            row_number=index,
            sku=None,
            name=name_text or None,
            selling_price=price_value,
            current_stock=qty_value,
            minimum_stock=0,
            unit="unit",
            status=None,
            row_status=row_status,
            errors=errors,
            is_duplicate=False,
            action=ImportRowAction.CREATE,
            confidence=confidence,
        )
