import io

import cv2
import numpy as np
import openpyxl
import pytest
from PIL import Image

from app.services.receipt_ocr_service import OcrEngine


def _csv_bytes(rows: list[list[str]]) -> bytes:
    return "\n".join(",".join(cell for cell in row) for row in rows).encode("utf-8")


def _xlsx_bytes(rows: list[list]) -> bytes:
    workbook = openpyxl.Workbook()
    sheet = workbook.active
    for row in rows:
        sheet.append(row)
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def _jpeg_bytes(size=(40, 40), color=(255, 255, 255)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, format="JPEG")
    return buffer.getvalue()


CSV_HEADERS = ["Product Code", "Product Name", "Category", "Supplier", "Cost Price", "Selling Price", "Qty", "Min Stock", "Unit"]


def test_csv_preview_maps_columns_by_alias_and_flags_status(client, register_business):
    headers, _ = register_business(email="import-csv@example.com")
    content = _csv_bytes(
        [
            CSV_HEADERS,
            ["IMP-1", "Blue Widget", "", "", "10.00", "19.99", "5", "2", "unit"],
        ]
    )
    response = client.post(
        "/api/products/import/spreadsheet/preview",
        headers=headers,
        files={"file": ("products.csv", content, "text/csv")},
    )
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    mapping = {m["source_column"]: m["mapped_field"] for m in data["mapping"]}
    assert mapping["Product Code"] == "sku"
    assert mapping["Product Name"] == "name"
    assert mapping["Qty"] == "current_stock"
    assert data["summary"] == {"total_rows": 1, "ready": 1, "needs_attention": 0, "duplicates": 0}
    row = data["rows"][0]
    assert row["sku"] == "IMP-1"
    assert row["selling_price"] == "19.99"
    assert row["row_status"] == "ready"
    assert row["action"] == "create"


def test_xlsx_preview_parses_real_workbook(client, register_business):
    headers, _ = register_business(email="import-xlsx@example.com")
    content = _xlsx_bytes(
        [
            CSV_HEADERS,
            ["IMP-X1", "Excel Product", "", "", 12, 25, 3, 1, "unit"],
        ]
    )
    response = client.post(
        "/api/products/import/spreadsheet/preview",
        headers=headers,
        files={"file": ("products.xlsx", content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert response.status_code == 200, response.text
    row = response.json()["data"]["rows"][0]
    assert row["sku"] == "IMP-X1"
    assert row["cost_price"] == "12"


def test_malformed_csv_and_xlsx_return_clean_errors_not_500(client, register_business):
    headers, _ = register_business(email="import-malformed@example.com")
    empty = client.post(
        "/api/products/import/spreadsheet/preview", headers=headers, files={"file": ("empty.csv", b"", "text/csv")}
    )
    assert empty.status_code == 422

    bad_xlsx = client.post(
        "/api/products/import/spreadsheet/preview",
        headers=headers,
        files={"file": ("broken.xlsx", b"not a real xlsx file", "application/octet-stream")},
    )
    assert bad_xlsx.status_code == 422

    unsupported = client.post(
        "/api/products/import/spreadsheet/preview",
        headers=headers,
        files={"file": ("products.txt", b"sku,name\nA,B", "text/plain")},
    )
    assert unsupported.status_code == 422


def test_missing_required_fields_are_flagged_needs_attention(client, register_business):
    headers, _ = register_business(email="import-missing@example.com")
    content = _csv_bytes(
        [
            CSV_HEADERS,
            ["", "No SKU Product", "", "", "10.00", "20.00", "1", "0", "unit"],
            ["IMP-2", "", "", "", "10.00", "20.00", "1", "0", "unit"],
            ["IMP-3", "Bad Price", "", "", "not-a-number", "20.00", "1", "0", "unit"],
        ]
    )
    response = client.post(
        "/api/products/import/spreadsheet/preview", headers=headers, files={"file": ("p.csv", content, "text/csv")}
    )
    data = response.json()["data"]
    assert data["summary"]["needs_attention"] == 3
    assert all(row["row_status"] == "needs_attention" for row in data["rows"])
    assert "SKU is required" in data["rows"][0]["errors"]
    assert "Name is required" in data["rows"][1]["errors"]
    assert any("not a valid number" in e for e in data["rows"][2]["errors"])


def test_duplicate_sku_against_existing_product_defaults_to_skip(client, register_business):
    headers, _ = register_business(email="import-dup-existing@example.com")
    client.post(
        "/api/products",
        json={"sku": "DUP-1", "name": "Existing", "cost_price": "1", "selling_price": "2", "current_stock": 1, "minimum_stock": 0},
        headers=headers,
    )
    content = _csv_bytes([CSV_HEADERS, ["DUP-1", "Reimported", "", "", "1.00", "2.00", "5", "0", "unit"]])
    response = client.post(
        "/api/products/import/spreadsheet/preview", headers=headers, files={"file": ("p.csv", content, "text/csv")}
    )
    row = response.json()["data"]["rows"][0]
    assert row["is_duplicate"] is True
    assert row["row_status"] == "duplicate"
    assert row["action"] == "skip"


def test_duplicate_sku_within_file_is_flagged(client, register_business):
    headers, _ = register_business(email="import-dup-file@example.com")
    content = _csv_bytes(
        [
            CSV_HEADERS,
            ["SAME-1", "First", "", "", "1.00", "2.00", "1", "0", "unit"],
            ["SAME-1", "Second", "", "", "1.00", "2.00", "1", "0", "unit"],
        ]
    )
    response = client.post(
        "/api/products/import/spreadsheet/preview", headers=headers, files={"file": ("p.csv", content, "text/csv")}
    )
    rows = response.json()["data"]["rows"]
    assert rows[1]["row_status"] == "needs_attention"
    assert any("Duplicate SKU" in e for e in rows[1]["errors"])


def test_preview_never_writes_to_the_database(client, register_business):
    headers, _ = register_business(email="import-no-write@example.com")
    content = _csv_bytes([CSV_HEADERS, ["IMP-9", "Should not exist yet", "", "", "1.00", "2.00", "1", "0", "unit"]])
    client.post("/api/products/import/spreadsheet/preview", headers=headers, files={"file": ("p.csv", content, "text/csv")})
    listed = client.get("/api/products", headers=headers).json()["data"]
    assert listed == []


def test_confirm_creates_products_through_the_real_product_service(client, register_business):
    headers, _ = register_business(email="import-confirm@example.com")
    payload = {
        "rows": [
            {
                "row_number": 1, "sku": "CONF-1", "name": "Confirmed Product",
                "cost_price": "5.00", "selling_price": "9.00", "current_stock": 10, "minimum_stock": 2,
                "unit": "unit", "status": "ACTIVE", "action": "create",
            }
        ]
    }
    response = client.post("/api/products/import/confirm", headers=headers, json=payload)
    assert response.status_code == 200, response.text
    result = response.json()["data"]
    assert result == {"created": 1, "updated": 0, "skipped": 0, "failed": 0, "results": [
        {"row_number": 1, "status": "created", "product_id": result["results"][0]["product_id"], "error": None}
    ]}
    created = client.get("/api/products", headers=headers).json()["data"]
    assert created[0]["sku"] == "CONF-1"
    assert created[0]["current_stock"] == 10


def test_confirm_with_update_action_updates_the_existing_product(client, register_business):
    headers, _ = register_business(email="import-confirm-update@example.com")
    existing = client.post(
        "/api/products",
        json={"sku": "UPD-1", "name": "Old name", "cost_price": "1", "selling_price": "2", "current_stock": 1, "minimum_stock": 0},
        headers=headers,
    ).json()["data"]

    payload = {"rows": [{
        "row_number": 1, "sku": "UPD-1", "name": "New name", "cost_price": "1.00", "selling_price": "3.00",
        "minimum_stock": 0, "unit": "unit", "status": "ACTIVE", "action": "update", "existing_product_id": existing["id"],
    }]}
    response = client.post("/api/products/import/confirm", headers=headers, json=payload)
    result = response.json()["data"]
    assert result["updated"] == 1
    refreshed = client.get(f"/api/products/{existing['id']}", headers=headers).json()["data"]
    assert refreshed["name"] == "New name"
    assert refreshed["selling_price"] == "3.00"


def test_confirm_skip_action_creates_nothing(client, register_business):
    headers, _ = register_business(email="import-confirm-skip@example.com")
    payload = {"rows": [{"row_number": 1, "sku": "SKIP-1", "name": "Skip me", "action": "skip"}]}
    response = client.post("/api/products/import/confirm", headers=headers, json=payload)
    result = response.json()["data"]
    assert result == {"created": 0, "updated": 0, "skipped": 1, "failed": 0, "results": [
        {"row_number": 1, "status": "skipped", "product_id": None, "error": None}
    ]}
    assert client.get("/api/products", headers=headers).json()["data"] == []


def test_confirm_one_bad_row_does_not_sink_the_batch(client, register_business):
    headers, _ = register_business(email="import-confirm-partial@example.com")
    payload = {"rows": [
        {"row_number": 1, "sku": "GOOD-1", "name": "Good row", "cost_price": "1.00", "selling_price": "2.00", "current_stock": 1, "minimum_stock": 0, "unit": "unit", "status": "ACTIVE", "action": "create"},
        {"row_number": 2, "sku": "", "name": "Bad row missing sku", "cost_price": "1.00", "selling_price": "2.00", "current_stock": 1, "minimum_stock": 0, "unit": "unit", "status": "ACTIVE", "action": "create"},
    ]}
    response = client.post("/api/products/import/confirm", headers=headers, json=payload)
    assert response.status_code == 200, response.text
    result = response.json()["data"]
    assert result["created"] == 1
    assert result["failed"] == 1
    assert result["results"][1]["status"] == "failed"
    assert client.get("/api/products", headers=headers).json()["data"][0]["sku"] == "GOOD-1"


def test_import_preview_and_confirm_are_tenant_isolated(client, register_business):
    headers_a, _ = register_business(business_name="Import A", email="import-tenant-a@example.com")
    headers_b, _ = register_business(business_name="Import B", email="import-tenant-b@example.com")
    other_product = client.post(
        "/api/products",
        json={"sku": "OTHER-SKU", "name": "Business B product", "cost_price": "1", "selling_price": "2", "current_stock": 1, "minimum_stock": 0},
        headers=headers_b,
    ).json()["data"]

    content = _csv_bytes([CSV_HEADERS, ["OTHER-SKU", "Attempted reimport", "", "", "1.00", "2.00", "1", "0", "unit"]])
    preview = client.post(
        "/api/products/import/spreadsheet/preview", headers=headers_a, files={"file": ("p.csv", content, "text/csv")}
    ).json()["data"]
    # business A has never created OTHER-SKU, so from A's perspective it is not a duplicate.
    assert preview["rows"][0]["is_duplicate"] is False

    hijack = client.post(
        "/api/products/import/confirm",
        headers=headers_a,
        json={"rows": [{
            "row_number": 1, "sku": "IRRELEVANT", "name": "hijack", "action": "update",
            "existing_product_id": other_product["id"],
        }]},
    )
    result = hijack.json()["data"]
    assert result["updated"] == 0
    assert result["failed"] == 1
    untouched = client.get(f"/api/products/{other_product['id']}", headers=headers_b).json()["data"]
    assert untouched["name"] == "Business B product"


def test_import_requires_products_create_permission(client, register_business):
    owner_headers, _ = register_business(email="import-rbac@example.com")
    employee = client.post(
        "/api/users",
        json={"full_name": "Employee", "email": "import-rbac-employee@example.com", "role": "EMPLOYEE"},
        headers=owner_headers,
    ).json()["data"]
    login = client.post(
        "/api/auth/login", json={"email": "import-rbac-employee@example.com", "password": employee["temporary_password"]}
    )
    employee_headers = {"Authorization": f"Bearer {login.json()['data']['access_token']}"}

    content = _csv_bytes([CSV_HEADERS, ["X-1", "X", "", "", "1", "2", "1", "0", "unit"]])
    assert client.post(
        "/api/products/import/spreadsheet/preview", headers=employee_headers, files={"file": ("p.csv", content, "text/csv")}
    ).status_code == 403
    assert client.post(
        "/api/products/import/confirm", headers=employee_headers, json={"rows": [{"row_number": 1, "action": "skip"}]}
    ).status_code == 403


def _fake_receipt_data() -> dict:
    # Mimics pytesseract.image_to_data's Output.DICT shape: two lines, each
    # "<name words...> <qty> <price>" -- word-level confidences included.
    words = [
        ("Gold", 95, 0, 0, 0), ("Ring", 96, 0, 0, 0), ("2", 91, 0, 0, 0), ("8500", 93, 0, 0, 0),
        ("Silver", 40, 0, 0, 1), ("Chain", 45, 0, 0, 1), ("1", 88, 0, 0, 1), ("1200", 55, 0, 0, 1),
    ]
    return {
        "text": [w[0] for w in words],
        "conf": [w[1] for w in words],
        "block_num": [w[2] for w in words],
        "par_num": [w[3] for w in words],
        "line_num": [w[4] for w in words],
    }


def test_receipt_preview_extracts_multiple_line_items_with_confidence(client, register_business, monkeypatch):
    headers, _ = register_business(email="import-receipt@example.com")
    monkeypatch.setattr(OcrEngine, "read", lambda self, image: _fake_receipt_data())

    response = client.post(
        "/api/products/import/receipt/preview",
        headers=headers,
        files={"file": ("receipt.jpg", _jpeg_bytes(), "image/jpeg")},
    )
    assert response.status_code == 200, response.text
    rows = response.json()["data"]["rows"]
    assert len(rows) == 2

    confident_row = rows[0]
    assert confident_row["name"] == "Gold Ring"
    assert confident_row["current_stock"] == 2
    assert confident_row["selling_price"] == "8500"
    assert confident_row["row_status"] == "ready"
    assert confident_row["confidence"]["name"] >= 90

    low_confidence_row = rows[1]
    assert low_confidence_row["row_status"] == "needs_attention"
    assert low_confidence_row["confidence"]["name"] < 80
    assert any("review" in e.lower() for e in low_confidence_row["errors"])
    # sku is never invented for receipt-derived rows
    assert confident_row["sku"] is None and low_confidence_row["sku"] is None


def test_receipt_preview_never_writes_to_the_database(client, register_business, monkeypatch):
    headers, _ = register_business(email="import-receipt-no-write@example.com")
    monkeypatch.setattr(OcrEngine, "read", lambda self, image: _fake_receipt_data())
    client.post(
        "/api/products/import/receipt/preview", headers=headers, files={"file": ("receipt.jpg", _jpeg_bytes(), "image/jpeg")}
    )
    assert client.get("/api/products", headers=headers).json()["data"] == []


def test_receipt_preview_rejects_invalid_image(client, register_business):
    headers, _ = register_business(email="import-receipt-invalid@example.com")
    response = client.post(
        "/api/products/import/receipt/preview",
        headers=headers,
        files={"file": ("receipt.jpg", b"this is not an image", "image/jpeg")},
    )
    assert response.status_code == 422

    wrong_extension = client.post(
        "/api/products/import/receipt/preview",
        headers=headers,
        files={"file": ("receipt.txt", _jpeg_bytes(), "image/jpeg")},
    )
    assert wrong_extension.status_code == 422


def test_receipt_preview_handles_no_detected_lines_gracefully(client, register_business, monkeypatch):
    headers, _ = register_business(email="import-receipt-empty@example.com")
    monkeypatch.setattr(OcrEngine, "read", lambda self, image: {"text": [], "conf": [], "block_num": [], "par_num": [], "line_num": []})
    response = client.post(
        "/api/products/import/receipt/preview", headers=headers, files={"file": ("receipt.jpg", _jpeg_bytes(), "image/jpeg")}
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["rows"] == []
    assert len(data["warnings"]) == 1


def test_receipt_preview_ocr_is_actually_invoked_with_preprocessed_image(client, register_business, monkeypatch):
    headers, _ = register_business(email="import-receipt-preprocess@example.com")
    seen = {}

    def fake_read(self, image):
        seen["shape"] = image.shape
        seen["dtype"] = str(image.dtype)
        return _fake_receipt_data()

    monkeypatch.setattr(OcrEngine, "read", fake_read)
    client.post(
        "/api/products/import/receipt/preview", headers=headers, files={"file": ("receipt.jpg", _jpeg_bytes((60, 30)), "image/jpeg")}
    )
    # preprocess() must hand OCR a single-channel (grayscale/threshold) image, proving
    # the OpenCV pipeline actually ran rather than being skipped.
    assert len(seen["shape"]) == 2
    assert seen["dtype"] == "uint8"
