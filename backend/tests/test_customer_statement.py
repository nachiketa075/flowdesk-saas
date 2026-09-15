import uuid


def _login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['data']['access_token']}"}


def _seed_activity(client, headers, *, marker=None, price="200.00", payment_amount=None, quantity=1):
    marker = marker or uuid.uuid4().hex[:8]
    customer = client.post(
        "/api/customers",
        json={"name": f"Statement Customer {marker}", "email": f"{marker}@example.com", "address": "10 MG Road", "city": "Pune", "state": "Maharashtra", "country": "India"},
        headers=headers,
    ).json()["data"]
    product = client.post(
        "/api/products",
        json={"sku": f"STMT-{marker}", "name": f"Statement Product {marker}", "cost_price": "40.00", "selling_price": price, "current_stock": 20, "minimum_stock": 1},
        headers=headers,
    ).json()["data"]
    order = client.post(
        "/api/orders",
        json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": quantity, "unit_price": price, "discount": "0.00", "tax": "0.00"}]},
        headers=headers,
    ).json()["data"]
    confirmed = client.post(f"/api/orders/{order['id']}/confirm", headers=headers)
    assert confirmed.status_code == 200, confirmed.text
    invoice = client.post("/api/invoices", json={"order_id": order["id"]}, headers=headers).json()["data"]
    issued = client.post(f"/api/invoices/{invoice['id']}/issue", headers=headers)
    assert issued.status_code == 200, issued.text
    invoice = issued.json()["data"]

    payment = None
    if payment_amount:
        payment = client.post(
            "/api/payments", json={"order_id": order["id"], "amount": payment_amount, "method": "CARD"}, headers=headers
        ).json()["data"]

    return {"customer": customer, "product": product, "order": order, "invoice": invoice, "payment": payment}


def test_statement_reflects_invoice_and_payment(client, register_business):
    headers, _ = register_business(email="stmt-basic@example.com")
    seeded = _seed_activity(client, headers, price="200.00", payment_amount="80.00")

    response = client.get(f"/api/customers/{seeded['customer']['id']}/statement", headers=headers)
    assert response.status_code == 200, response.text
    data = response.json()["data"]

    assert data["summary"]["total_invoiced"] == "200.00"
    assert data["summary"]["total_paid"] == "80.00"
    assert data["summary"]["outstanding_balance"] == "120.00"
    assert data["summary"]["currency"] == "USD"
    assert data["customer"]["name"] == seeded["customer"]["name"]
    assert data["business"]["name"]

    rows = data["rows"]
    assert len(rows) == 2
    # The two rows can legitimately land in either order here (both events
    # happen within the same test's DB transaction/clock window), so assert
    # by type rather than a fixed position.
    by_type = {row["type"]: row for row in rows}
    assert set(by_type) == {"INVOICE_ISSUED", "PAYMENT_RECEIVED"}

    invoice_row = by_type["INVOICE_ISSUED"]
    assert invoice_row["reference"] == seeded["invoice"]["invoice_number"]
    assert invoice_row["debit"] == "200.00"
    assert invoice_row["credit"] == "0.00"
    assert invoice_row["invoice_id"] == seeded["invoice"]["id"]

    payment_row = by_type["PAYMENT_RECEIVED"]
    assert payment_row["credit"] == "80.00"
    assert payment_row["debit"] == "0.00"

    # Regardless of ordering, the final running balance must match the total.
    assert rows[-1]["balance"] == "120.00"


def test_statement_running_balance_matches_outstanding_summary(client, register_business):
    headers, _ = register_business(email="stmt-balance@example.com")
    seeded = _seed_activity(client, headers, price="150.00", payment_amount="150.00")

    statement = client.get(f"/api/customers/{seeded['customer']['id']}/statement", headers=headers).json()["data"]
    summary_response = client.get(f"/api/customers/{seeded['customer']['id']}/summary", headers=headers).json()["data"]

    assert statement["rows"][-1]["balance"] == statement["summary"]["outstanding_balance"]
    assert statement["summary"]["outstanding_balance"] == summary_response["outstanding_balance"]
    assert statement["summary"]["outstanding_balance"] == "0.00"


def test_statement_reflects_refund_without_double_counting(client, register_business):
    headers, _ = register_business(email="stmt-refund@example.com")
    seeded = _seed_activity(client, headers, price="200.00", payment_amount="200.00")

    refunded = client.put(
        f"/api/payments/{seeded['payment']['id']}", json={"status": "REFUNDED"}, headers=headers
    )
    assert refunded.status_code == 200, refunded.text

    data = client.get(f"/api/customers/{seeded['customer']['id']}/statement", headers=headers).json()["data"]
    rows = data["rows"]
    assert sorted(r["type"] for r in rows) == sorted(["INVOICE_ISSUED", "PAYMENT_RECEIVED", "PAYMENT_REFUNDED"])
    by_type = {row["type"]: row for row in rows}
    assert by_type["PAYMENT_RECEIVED"]["credit"] == "200.00"
    assert by_type["PAYMENT_REFUNDED"]["debit"] == "200.00"
    # Net effect of received-then-refunded is zero, same as the existing
    # amount_paid/balance_due reconciliation (which excludes refunded payments)
    # -- the final cumulative balance is order-invariant.
    assert rows[-1]["balance"] == "200.00"
    assert data["summary"]["total_paid"] == "0.00"
    assert data["summary"]["outstanding_balance"] == "200.00"


def test_statement_excludes_draft_invoices(client, register_business):
    headers, _ = register_business(email="stmt-draft@example.com")
    customer = client.post("/api/customers", json={"name": "Draft Only Customer"}, headers=headers).json()["data"]
    product = client.post(
        "/api/products", json={"sku": "STMT-DRAFT", "name": "Draft Product", "cost_price": "10.00", "selling_price": "50.00", "current_stock": 5, "minimum_stock": 1},
        headers=headers,
    ).json()["data"]
    order = client.post(
        "/api/orders", json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 1, "unit_price": "50.00", "discount": "0.00", "tax": "0.00"}]},
        headers=headers,
    ).json()["data"]
    client.post(f"/api/orders/{order['id']}/confirm", headers=headers)
    client.post("/api/invoices", json={"order_id": order["id"]}, headers=headers)  # left as DRAFT, never issued

    data = client.get(f"/api/customers/{customer['id']}/statement", headers=headers).json()["data"]
    assert data["rows"] == []
    assert data["summary"]["total_invoiced"] == "0.00"


def test_statement_empty_customer_has_zero_totals(client, register_business):
    headers, _ = register_business(email="stmt-empty@example.com")
    customer = client.post("/api/customers", json={"name": "No Activity Customer"}, headers=headers).json()["data"]

    response = client.get(f"/api/customers/{customer['id']}/statement", headers=headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["rows"] == []
    assert data["summary"] == {"total_invoiced": "0.00", "total_paid": "0.00", "outstanding_balance": "0.00", "currency": "USD"}


def test_statement_requires_authentication(client):
    assert client.get(f"/api/customers/{uuid.uuid4()}/statement").status_code == 401


def test_statement_requires_permission(client, register_business):
    owner_headers, _ = register_business(email="stmt-perm@example.com")
    customer = client.post("/api/customers", json={"name": "Perm Customer"}, headers=owner_headers).json()["data"]
    employee = client.post(
        "/api/users", json={"full_name": "Employee", "email": "stmt-employee@example.com", "role": "EMPLOYEE"}, headers=owner_headers,
    ).json()["data"]
    employee_headers = _login(client, "stmt-employee@example.com", employee["temporary_password"])

    # EMPLOYEE has customers:read, so the statement should be reachable.
    assert client.get(f"/api/customers/{customer['id']}/statement", headers=employee_headers).status_code == 200


def test_statement_unknown_customer_returns_404(client, register_business):
    headers, _ = register_business(email="stmt-404@example.com")
    response = client.get(f"/api/customers/{uuid.uuid4()}/statement", headers=headers)
    assert response.status_code == 404


def test_statement_tenant_isolation(client, register_business):
    headers_a, _ = register_business(business_name="Statement Tenant A", email="stmt-tenant-a@example.com")
    headers_b, _ = register_business(business_name="Statement Tenant B", email="stmt-tenant-b@example.com")
    seeded = _seed_activity(client, headers_b, price="100.00", payment_amount="50.00")

    response = client.get(f"/api/customers/{seeded['customer']['id']}/statement", headers=headers_a)
    assert response.status_code == 404

    pdf_response = client.get(f"/api/customers/{seeded['customer']['id']}/statement/pdf", headers=headers_a)
    assert pdf_response.status_code == 404


def test_statement_pagination(client, register_business):
    headers, _ = register_business(email="stmt-page@example.com")
    customer = client.post("/api/customers", json={"name": "Paginated Customer"}, headers=headers).json()["data"]
    product = client.post(
        "/api/products", json={"sku": "STMT-PAGE", "name": "Page Product", "cost_price": "10.00", "selling_price": "50.00", "current_stock": 20, "minimum_stock": 1},
        headers=headers,
    ).json()["data"]
    for _ in range(3):
        order = client.post(
            "/api/orders", json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 1, "unit_price": "50.00", "discount": "0.00", "tax": "0.00"}]},
            headers=headers,
        ).json()["data"]
        client.post(f"/api/orders/{order['id']}/confirm", headers=headers)
        invoice = client.post("/api/invoices", json={"order_id": order["id"]}, headers=headers).json()["data"]
        client.post(f"/api/invoices/{invoice['id']}/issue", headers=headers)

    page1 = client.get(f"/api/customers/{customer['id']}/statement?page=1&page_size=2", headers=headers).json()
    assert len(page1["data"]["rows"]) == 2
    assert page1["meta"]["total"] == 3
    assert page1["meta"]["total_pages"] == 2

    page2 = client.get(f"/api/customers/{customer['id']}/statement?page=2&page_size=2", headers=headers).json()
    assert len(page2["data"]["rows"]) == 1


def test_statement_pdf_download(client, register_business):
    headers, _ = register_business(email="stmt-pdf@example.com")
    seeded = _seed_activity(client, headers, price="120.00", payment_amount="60.00")

    response = client.get(f"/api/customers/{seeded['customer']['id']}/statement/pdf", headers=headers)
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.content.startswith(b"%PDF")


def test_statement_pdf_handles_empty_history(client, register_business):
    headers, _ = register_business(email="stmt-pdf-empty@example.com")
    customer = client.post("/api/customers", json={"name": "Empty PDF Customer"}, headers=headers).json()["data"]

    response = client.get(f"/api/customers/{customer['id']}/statement/pdf", headers=headers)
    assert response.status_code == 200
    assert response.content.startswith(b"%PDF")
