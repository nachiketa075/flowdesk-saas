import uuid
from datetime import date, timedelta


def _login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['data']['access_token']}"}


def _create_order(client, headers, *, price="100.00", quantity=2, item_discount="10.00", item_tax="5.00", order_discount="7.00", order_tax="2.00"):
    marker = uuid.uuid4().hex[:8]
    customer = client.post(
        "/api/customers",
        json={
            "name": "Invoice Customer",
            "email": "billing@example.com",
            "company": "Original Customer Co",
            "address": "10 Market Street",
        },
        headers=headers,
    ).json()["data"]
    product = client.post(
        "/api/products",
        json={
            "sku": f"INV-{marker}",
            "name": "Consulting package",
            "description": "Original description",
            "cost_price": "20.00",
            "selling_price": price,
            "current_stock": 50,
            "minimum_stock": 1,
        },
        headers=headers,
    ).json()["data"]
    response = client.post(
        "/api/orders",
        json={
            "customer_id": customer["id"],
            "items": [{
                "product_id": product["id"],
                "quantity": quantity,
                "unit_price": price,
                "discount": item_discount,
                "tax": item_tax,
            }],
            "discount": order_discount,
            "tax": order_tax,
            "notes": "Order snapshot note",
        },
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()["data"], customer, product


def _create_invoice(client, headers, order_id, **overrides):
    payload = {"order_id": order_id, **overrides}
    response = client.post("/api/invoices", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()["data"]


def test_create_invoice_snapshots_order_and_calculates_decimal_totals(client, register_business):
    headers, _ = register_business(business_name="Snapshot Business", email="invoice1@example.com")
    order, customer, product = _create_order(client, headers)

    invoice = _create_invoice(client, headers, order["id"])

    assert invoice["invoice_number"].startswith("INV-")
    assert invoice["status"] == "DRAFT"
    assert invoice["currency"] == "USD"
    assert invoice["subtotal"] == "200.00"
    assert invoice["discount"] == "17.00"
    assert invoice["tax"] == "7.00"
    assert invoice["total"] == "190.00"
    assert invoice["balance_due"] == "190.00"
    assert invoice["customer_name"] == customer["name"]
    assert invoice["business_name"] == "Snapshot Business"
    assert invoice["items"][0]["item_name"] == product["name"]
    assert invoice["items"][0]["line_total"] == "195.00"


def test_invoice_snapshot_survives_customer_and_product_changes(client, register_business):
    headers, _ = register_business(email="invoice2@example.com")
    order, customer, product = _create_order(client, headers, price="5000.00", quantity=1, item_discount="0", item_tax="0", order_discount="0", order_tax="0")
    invoice = _create_invoice(client, headers, order["id"])

    assert client.put(f"/api/customers/{customer['id']}", json={"name": "Changed Customer"}, headers=headers).status_code == 200
    assert client.put(f"/api/products/{product['id']}", json={"name": "Changed Product", "selling_price": "6000.00"}, headers=headers).status_code == 200

    saved = client.get(f"/api/invoices/{invoice['id']}", headers=headers).json()["data"]
    assert saved["customer_name"] == "Invoice Customer"
    assert saved["items"][0]["item_name"] == "Consulting package"
    assert saved["items"][0]["unit_price"] == "5000.00"


def test_generate_from_order_endpoint_and_duplicate_prevention(client, register_business):
    headers, _ = register_business(email="invoice3@example.com")
    order, _, _ = _create_order(client, headers)
    first = client.post(f"/api/invoices/from-order/{order['id']}", json={}, headers=headers)
    assert first.status_code == 201

    duplicate = client.post("/api/invoices", json={"order_id": order["id"]}, headers=headers)
    assert duplicate.status_code == 409


def test_draft_update_recalculates_server_side_and_issued_invoice_is_locked(client, register_business):
    headers, _ = register_business(email="invoice4@example.com")
    order, _, product = _create_order(client, headers, item_discount="0", item_tax="0", order_discount="0", order_tax="0")
    invoice = _create_invoice(client, headers, order["id"])

    update = client.put(
        f"/api/invoices/{invoice['id']}",
        json={
            "notes": "Reviewed",
            "items": [{
                "product_id": product["id"],
                "item_name": "Custom snapshot label",
                "quantity": 3,
                "unit_price": "12.345",
                "discount": "1.00",
                "tax": "2.00",
            }],
        },
        headers=headers,
    )
    assert update.status_code == 200, update.text
    data = update.json()["data"]
    assert data["subtotal"] == "37.05"
    assert data["total"] == "38.05"
    assert data["items"][0]["line_total"] == "38.05"

    assert client.post(f"/api/invoices/{invoice['id']}/issue", headers=headers).status_code == 200
    locked = client.put(f"/api/invoices/{invoice['id']}", json={"notes": "Too late"}, headers=headers)
    assert locked.status_code == 409


def test_invalid_invoice_dates_and_discounts_are_rejected(client, register_business):
    headers, _ = register_business(email="invoice5@example.com")
    order, _, product = _create_order(client, headers, item_discount="0", item_tax="0", order_discount="0", order_tax="0")
    bad_dates = client.post(
        "/api/invoices",
        json={"order_id": order["id"], "invoice_date": "2026-09-10", "due_date": "2026-09-09"},
        headers=headers,
    )
    assert bad_dates.status_code == 422

    invoice = _create_invoice(client, headers, order["id"])
    bad_discount = client.put(
        f"/api/invoices/{invoice['id']}",
        json={"items": [{"product_id": product["id"], "item_name": "Item", "quantity": 1, "unit_price": "5.00", "discount": "6.00", "tax": "0"}]},
        headers=headers,
    )
    assert bad_discount.status_code == 422


def test_issue_partial_and_full_payment_reconciliation(client, register_business):
    headers, _ = register_business(email="invoice6@example.com")
    order, _, _ = _create_order(client, headers, price="25", quantity=2, item_discount="0", item_tax="0", order_discount="0", order_tax="0")
    invoice = _create_invoice(client, headers, order["id"])
    issued = client.post(f"/api/invoices/{invoice['id']}/issue", headers=headers).json()["data"]
    assert issued["status"] == "ISSUED"

    first = client.post("/api/payments", json={"order_id": order["id"], "amount": "20.00", "method": "CASH"}, headers=headers)
    assert first.status_code == 201
    assert first.json()["data"]["invoice_id"] == invoice["id"]
    partial = client.get(f"/api/invoices/{invoice['id']}", headers=headers).json()["data"]
    assert partial["amount_paid"] == "20.00"
    assert partial["balance_due"] == "30.00"
    assert partial["status"] == "PARTIALLY_PAID"

    client.post("/api/payments", json={"order_id": order["id"], "amount": "30.00", "method": "BANK_TRANSFER"}, headers=headers)
    paid = client.get(f"/api/invoices/{invoice['id']}", headers=headers).json()["data"]
    assert paid["amount_paid"] == "50.00"
    assert paid["balance_due"] == "0.00"
    assert paid["status"] == "PAID"
    assert len(paid["payments"]) == 2


def test_payment_recorded_before_invoice_is_reconciled_and_linked(client, register_business):
    headers, _ = register_business(email="invoice7@example.com")
    order, _, _ = _create_order(client, headers, price="50", quantity=2, item_discount="0", item_tax="0", order_discount="0", order_tax="0")
    payment = client.post("/api/payments", json={"order_id": order["id"], "amount": "40.00", "method": "CARD"}, headers=headers).json()["data"]
    assert payment["invoice_id"] is None

    invoice = _create_invoice(client, headers, order["id"])
    assert invoice["amount_paid"] == "40.00"
    assert invoice["balance_due"] == "60.00"
    assert invoice["payments"][0]["id"] == payment["id"]
    issued = client.post(f"/api/invoices/{invoice['id']}/issue", headers=headers).json()["data"]
    assert issued["status"] == "PARTIALLY_PAID"


def test_cancel_rules_and_invalid_transitions(client, register_business):
    headers, _ = register_business(email="invoice8@example.com")
    order, _, _ = _create_order(client, headers, item_discount="0", item_tax="0", order_discount="0", order_tax="0")
    invoice = _create_invoice(client, headers, order["id"])
    cancelled = client.post(f"/api/invoices/{invoice['id']}/cancel", headers=headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["data"]["status"] == "CANCELLED"
    assert client.post(f"/api/invoices/{invoice['id']}/issue", headers=headers).status_code == 409
    assert client.post(f"/api/invoices/{invoice['id']}/cancel", headers=headers).status_code == 400


def test_overdue_status_filters_and_pdf(client, register_business):
    headers, _ = register_business(email="invoice9@example.com")
    order, _, _ = _create_order(client, headers)
    old_date = date.today() - timedelta(days=10)
    due_date = date.today() - timedelta(days=1)
    invoice = _create_invoice(client, headers, order["id"], invoice_date=old_date.isoformat(), due_date=due_date.isoformat())
    issued = client.post(f"/api/invoices/{invoice['id']}/issue", headers=headers).json()["data"]
    assert issued["status"] == "OVERDUE"

    filtered = client.get("/api/invoices?status=OVERDUE", headers=headers).json()["data"]
    assert [item["id"] for item in filtered] == [invoice["id"]]
    pdf = client.get(f"/api/invoices/{invoice['id']}/pdf", headers=headers)
    assert pdf.status_code == 200
    assert pdf.headers["content-type"] == "application/pdf"
    assert pdf.content.startswith(b"%PDF")


def test_invoice_list_search_filters_sort_and_pagination(client, register_business):
    headers, _ = register_business(email="invoice10@example.com")
    order, customer, _ = _create_order(client, headers)
    invoice = _create_invoice(client, headers, order["id"])

    response = client.get(
        f"/api/invoices?search=Invoice%20Customer&customer_id={customer['id']}&order_id={order['id']}&sort_by=total&sort_order=asc&page=1&page_size=1",
        headers=headers,
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["data"][0]["id"] == invoice["id"]
    assert payload["meta"]["total"] == 1


def test_invoice_tenant_isolation_for_every_operation(client, register_business):
    headers_a, _ = register_business(business_name="Invoice A", email="invoice-a@example.com")
    headers_b, _ = register_business(business_name="Invoice B", email="invoice-b@example.com")
    order_b, _, _ = _create_order(client, headers_b)
    invoice_b = _create_invoice(client, headers_b, order_b["id"])

    assert client.get(f"/api/invoices/{invoice_b['id']}", headers=headers_a).status_code == 404
    assert client.put(f"/api/invoices/{invoice_b['id']}", json={"notes": "intrusion"}, headers=headers_a).status_code == 404
    assert client.post(f"/api/invoices/{invoice_b['id']}/issue", headers=headers_a).status_code == 404
    assert client.post(f"/api/invoices/{invoice_b['id']}/cancel", headers=headers_a).status_code == 404
    assert client.get(f"/api/invoices/{invoice_b['id']}/pdf", headers=headers_a).status_code == 404
    assert client.post("/api/invoices", json={"order_id": order_b["id"]}, headers=headers_a).status_code == 404
    assert client.get("/api/invoices", headers=headers_a).json()["data"] == []


def test_invoice_rbac_enforced_server_side(client, register_business):
    owner_headers, _ = register_business(email="invoice11@example.com")
    order, _, _ = _create_order(client, owner_headers)
    employee = client.post(
        "/api/users",
        json={"full_name": "Employee", "email": "invoice-employee@example.com", "role": "EMPLOYEE"},
        headers=owner_headers,
    ).json()["data"]
    manager = client.post(
        "/api/users",
        json={"full_name": "Manager", "email": "invoice-manager@example.com", "role": "MANAGER"},
        headers=owner_headers,
    ).json()["data"]
    employee_headers = _login(client, "invoice-employee@example.com", employee["temporary_password"])
    manager_headers = _login(client, "invoice-manager@example.com", manager["temporary_password"])

    assert client.get("/api/invoices", headers=employee_headers).status_code == 403
    assert client.get("/api/invoices", headers=manager_headers).status_code == 200
    assert client.post("/api/invoices", json={"order_id": order["id"]}, headers=manager_headers).status_code == 403


def test_unknown_invoice_id_returns_not_found(client, register_business):
    headers, _ = register_business(email="invoice12@example.com")
    missing = uuid.uuid4()
    assert client.get(f"/api/invoices/{missing}", headers=headers).status_code == 404
    assert client.get(f"/api/invoices/{missing}/pdf", headers=headers).status_code == 404


def test_invoice_numbers_are_unique_within_a_tenant(client, register_business):
    headers, _ = register_business(email="invoice13@example.com")
    order_one, _, _ = _create_order(client, headers)
    order_two, _, _ = _create_order(client, headers)
    invoice_one = _create_invoice(client, headers, order_one["id"])
    invoice_two = _create_invoice(client, headers, order_two["id"])
    assert invoice_one["invoice_number"] != invoice_two["invoice_number"]
    assert int(invoice_two["invoice_number"].rsplit("-", 1)[1]) == int(invoice_one["invoice_number"].rsplit("-", 1)[1]) + 1


def test_cancelled_invoice_does_not_absorb_later_order_payments(client, register_business):
    headers, _ = register_business(email="invoice14@example.com")
    order, _, _ = _create_order(client, headers, item_discount="0", item_tax="0", order_discount="0", order_tax="0")
    invoice = _create_invoice(client, headers, order["id"])
    assert client.post(f"/api/invoices/{invoice['id']}/cancel", headers=headers).status_code == 200

    payment = client.post(
        "/api/payments",
        json={"order_id": order["id"], "amount": "20.00", "method": "CASH"},
        headers=headers,
    )
    assert payment.status_code == 201
    assert payment.json()["data"]["invoice_id"] is None
    saved = client.get(f"/api/invoices/{invoice['id']}", headers=headers).json()["data"]
    assert saved["status"] == "CANCELLED"
    assert saved["amount_paid"] == "0.00"


def test_order_with_active_invoice_must_cancel_invoice_first(client, register_business):
    headers, _ = register_business(email="invoice15@example.com")
    order, _, _ = _create_order(client, headers)
    invoice = _create_invoice(client, headers, order["id"])
    blocked = client.patch(f"/api/orders/{order['id']}/status", json={"status": "CANCELLED"}, headers=headers)
    assert blocked.status_code == 400
    assert "invoice" in blocked.json()["error"]["message"].lower()

    assert client.post(f"/api/invoices/{invoice['id']}/cancel", headers=headers).status_code == 200
    assert client.patch(f"/api/orders/{order['id']}/status", json={"status": "CANCELLED"}, headers=headers).status_code == 200
