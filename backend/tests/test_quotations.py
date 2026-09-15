import uuid

from app.models.audit_log import AuditLog


def _login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['data']['access_token']}"}


def _setup_customer_and_product(client, headers, *, marker=None, price="100.00", stock=50):
    marker = marker or uuid.uuid4().hex[:8]
    customer = client.post("/api/customers", json={"name": f"Quote Customer {marker}"}, headers=headers).json()["data"]
    product = client.post(
        "/api/products",
        json={
            "sku": f"QUO-{marker}", "name": f"Quote Widget {marker}",
            "cost_price": "40.00", "selling_price": price, "current_stock": stock, "minimum_stock": 1,
        },
        headers=headers,
    ).json()["data"]
    return customer, product


def _create_quotation(client, headers, customer_id, product_id, **overrides):
    payload = {
        "customer_id": customer_id,
        "items": [{"product_id": product_id, "quantity": 2, "unit_price": "100.00", "discount": "10.00", "tax": "5.00"}],
        "discount": "7.00", "tax": "2.00",
        **overrides,
    }
    response = client.post("/api/quotations", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()["data"]


def test_create_quotation_computes_totals_like_an_order(client, register_business):
    headers, _ = register_business(email="quote-create@example.com")
    customer, product = _setup_customer_and_product(client, headers)

    quotation = _create_quotation(client, headers, customer["id"], product["id"])
    # subtotal = 100*2 = 200; total = 200 - (10 item disc + 7 header disc) + (5 item tax + 2 header tax) = 190
    assert quotation["subtotal"] == "200.00"
    assert quotation["total"] == "190.00"
    assert quotation["status"] == "DRAFT"
    assert quotation["quotation_number"].startswith("QUO-")
    assert quotation["items"][0]["product_name"] == product["name"]
    assert quotation["items"][0]["sku"] == product["sku"]
    assert quotation["items"][0]["line_total"] == "195.00"  # 200 - 10 + 5


def test_quotation_snapshots_product_even_if_product_later_changes(client, register_business):
    headers, _ = register_business(email="quote-snapshot@example.com")
    customer, product = _setup_customer_and_product(client, headers)
    quotation = _create_quotation(client, headers, customer["id"], product["id"])

    client.put(
        f"/api/products/{product['id']}",
        json={"name": "Renamed Product", "sku": product["sku"], "cost_price": "40.00", "selling_price": "999.00", "current_stock": 50, "minimum_stock": 1},
        headers=headers,
    )

    refetched = client.get(f"/api/quotations/{quotation['id']}", headers=headers).json()["data"]
    assert refetched["items"][0]["product_name"] == product["name"]
    assert refetched["items"][0]["unit_price"] == "100.00"
    assert refetched["total"] == quotation["total"]


def test_quotation_creation_does_not_touch_stock(client, register_business):
    headers, _ = register_business(email="quote-stock@example.com")
    customer, product = _setup_customer_and_product(client, headers, stock=50)
    _create_quotation(client, headers, customer["id"], product["id"])

    refetched = client.get(f"/api/products/{product['id']}", headers=headers).json()["data"]
    assert refetched["current_stock"] == 50


def test_list_quotations_pagination_and_search(client, register_business):
    headers, _ = register_business(email="quote-list@example.com")
    customer, product = _setup_customer_and_product(client, headers)
    for _ in range(3):
        _create_quotation(client, headers, customer["id"], product["id"])

    page1 = client.get("/api/quotations?page=1&page_size=2", headers=headers).json()
    assert len(page1["data"]) == 2
    assert page1["meta"]["total"] == 3

    search = client.get(f"/api/quotations?search={customer['name']}", headers=headers).json()
    assert len(search["data"]) == 3


def test_list_quotations_status_filter(client, register_business):
    headers, _ = register_business(email="quote-filter@example.com")
    customer, product = _setup_customer_and_product(client, headers)
    quotation = _create_quotation(client, headers, customer["id"], product["id"])
    client.post(f"/api/quotations/{quotation['id']}/status", json={"status": "SENT"}, headers=headers)

    draft_only = client.get("/api/quotations?status=DRAFT", headers=headers).json()["data"]
    sent_only = client.get("/api/quotations?status=SENT", headers=headers).json()["data"]
    assert draft_only == []
    assert len(sent_only) == 1


def test_status_transition_matrix(client, register_business):
    headers, _ = register_business(email="quote-status@example.com")
    customer, product = _setup_customer_and_product(client, headers)
    quotation = _create_quotation(client, headers, customer["id"], product["id"])

    # DRAFT -> ACCEPTED directly is not allowed.
    invalid = client.post(f"/api/quotations/{quotation['id']}/status", json={"status": "ACCEPTED"}, headers=headers)
    assert invalid.status_code == 400

    sent = client.post(f"/api/quotations/{quotation['id']}/status", json={"status": "SENT"}, headers=headers)
    assert sent.status_code == 200
    assert sent.json()["data"]["status"] == "SENT"

    accepted = client.post(f"/api/quotations/{quotation['id']}/status", json={"status": "ACCEPTED"}, headers=headers)
    assert accepted.status_code == 200
    assert accepted.json()["data"]["status"] == "ACCEPTED"

    # ACCEPTED -> CONVERTED is not a manual transition (must go via convert-to-order).
    invalid_convert = client.post(f"/api/quotations/{quotation['id']}/status", json={"status": "CONVERTED"}, headers=headers)
    assert invalid_convert.status_code == 400


def test_rejected_quotation_is_terminal(client, register_business):
    headers, _ = register_business(email="quote-terminal@example.com")
    customer, product = _setup_customer_and_product(client, headers)
    quotation = _create_quotation(client, headers, customer["id"], product["id"])

    rejected = client.post(f"/api/quotations/{quotation['id']}/status", json={"status": "REJECTED"}, headers=headers)
    assert rejected.status_code == 200

    blocked = client.post(f"/api/quotations/{quotation['id']}/status", json={"status": "SENT"}, headers=headers)
    assert blocked.status_code == 400


def test_only_draft_quotations_are_editable(client, register_business):
    headers, _ = register_business(email="quote-edit@example.com")
    customer, product = _setup_customer_and_product(client, headers)
    quotation = _create_quotation(client, headers, customer["id"], product["id"])

    edit_draft = client.patch(f"/api/quotations/{quotation['id']}", json={"notes": "updated"}, headers=headers)
    assert edit_draft.status_code == 200
    assert edit_draft.json()["data"]["notes"] == "updated"

    client.post(f"/api/quotations/{quotation['id']}/status", json={"status": "SENT"}, headers=headers)
    edit_sent = client.patch(f"/api/quotations/{quotation['id']}", json={"notes": "blocked"}, headers=headers)
    assert edit_sent.status_code == 409


def test_convert_to_order_preserves_quoted_prices_and_locks_quotation(client, register_business):
    headers, _ = register_business(email="quote-convert@example.com")
    customer, product = _setup_customer_and_product(client, headers, price="500.00")
    quotation = _create_quotation(
        client, headers, customer["id"], product["id"],
        items=[{"product_id": product["id"], "quantity": 3, "unit_price": "500.00", "discount": "0.00", "tax": "0.00"}],
        discount="0.00", tax="0.00",
    )
    client.post(f"/api/quotations/{quotation['id']}/status", json={"status": "SENT"}, headers=headers)
    client.post(f"/api/quotations/{quotation['id']}/status", json={"status": "ACCEPTED"}, headers=headers)

    # Change the product's live selling price -- the order must still use the quoted price.
    client.put(
        f"/api/products/{product['id']}",
        json={"name": product["name"], "sku": product["sku"], "cost_price": "40.00", "selling_price": "999.00", "current_stock": 50, "minimum_stock": 1},
        headers=headers,
    )

    response = client.post(f"/api/quotations/{quotation['id']}/convert-to-order", headers=headers)
    assert response.status_code == 201, response.text
    order = response.json()["data"]
    assert order["status"] == "PENDING"
    assert order["customer_id"] == customer["id"]
    assert order["total"] == "1500.00"
    assert order["items"][0]["unit_price"] == "500.00"

    refetched_quotation = client.get(f"/api/quotations/{quotation['id']}", headers=headers).json()["data"]
    assert refetched_quotation["status"] == "CONVERTED"
    assert refetched_quotation["converted_order_id"] == order["id"]

    # Stock is untouched by conversion (only order confirmation touches stock).
    refetched_product = client.get(f"/api/products/{product['id']}", headers=headers).json()["data"]
    assert refetched_product["current_stock"] == 50


def test_only_accepted_quotations_can_be_converted(client, register_business):
    headers, _ = register_business(email="quote-convert-guard@example.com")
    customer, product = _setup_customer_and_product(client, headers)
    quotation = _create_quotation(client, headers, customer["id"], product["id"])

    response = client.post(f"/api/quotations/{quotation['id']}/convert-to-order", headers=headers)
    assert response.status_code == 400


def test_double_conversion_is_blocked(client, register_business):
    headers, _ = register_business(email="quote-double@example.com")
    customer, product = _setup_customer_and_product(client, headers)
    quotation = _create_quotation(client, headers, customer["id"], product["id"])
    client.post(f"/api/quotations/{quotation['id']}/status", json={"status": "SENT"}, headers=headers)
    client.post(f"/api/quotations/{quotation['id']}/status", json={"status": "ACCEPTED"}, headers=headers)

    first = client.post(f"/api/quotations/{quotation['id']}/convert-to-order", headers=headers)
    assert first.status_code == 201
    first_order_id = first.json()["data"]["id"]

    second = client.post(f"/api/quotations/{quotation['id']}/convert-to-order", headers=headers)
    assert second.status_code in (400, 409)

    orders = client.get(f"/api/orders?customer_id={customer['id']}", headers=headers).json()["data"]
    assert len(orders) == 1
    assert orders[0]["id"] == first_order_id


def test_quotation_requires_authentication(client):
    assert client.get("/api/quotations").status_code == 401


def test_quotation_rbac_enforced_server_side(client, register_business):
    owner_headers, _ = register_business(email="quote-rbac@example.com")
    customer, product = _setup_customer_and_product(client, owner_headers)
    employee = client.post(
        "/api/users", json={"full_name": "Employee", "email": "quote-employee@example.com", "role": "EMPLOYEE"}, headers=owner_headers,
    ).json()["data"]
    employee_headers = _login(client, "quote-employee@example.com", employee["temporary_password"])

    assert client.get("/api/quotations", headers=employee_headers).status_code == 403
    assert client.post(
        "/api/quotations",
        json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 1}]},
        headers=employee_headers,
    ).status_code == 403


def test_quotation_tenant_isolation(client, register_business):
    headers_a, _ = register_business(business_name="Quote Tenant A", email="quote-tenant-a@example.com")
    headers_b, _ = register_business(business_name="Quote Tenant B", email="quote-tenant-b@example.com")
    customer_b, product_b = _setup_customer_and_product(client, headers_b)
    quotation_b = _create_quotation(client, headers_b, customer_b["id"], product_b["id"])

    assert client.get(f"/api/quotations/{quotation_b['id']}", headers=headers_a).status_code == 404
    assert client.patch(f"/api/quotations/{quotation_b['id']}", json={"notes": "hack"}, headers=headers_a).status_code == 404
    assert client.post(f"/api/quotations/{quotation_b['id']}/status", json={"status": "SENT"}, headers=headers_a).status_code == 404
    assert client.post(f"/api/quotations/{quotation_b['id']}/convert-to-order", headers=headers_a).status_code == 404
    assert client.get("/api/quotations", headers=headers_a).json()["data"] == []


def test_quotation_rejects_cross_tenant_customer_and_product(client, register_business):
    headers_a, _ = register_business(business_name="Cross Tenant A", email="quote-cross-a@example.com")
    headers_b, _ = register_business(business_name="Cross Tenant B", email="quote-cross-b@example.com")
    customer_b, product_b = _setup_customer_and_product(client, headers_b)
    customer_a, product_a = _setup_customer_and_product(client, headers_a)

    wrong_customer = client.post(
        "/api/quotations",
        json={"customer_id": customer_b["id"], "items": [{"product_id": product_a["id"], "quantity": 1}]},
        headers=headers_a,
    )
    assert wrong_customer.status_code == 422

    wrong_product = client.post(
        "/api/quotations",
        json={"customer_id": customer_a["id"], "items": [{"product_id": product_b["id"], "quantity": 1}]},
        headers=headers_a,
    )
    assert wrong_product.status_code == 422


def test_audit_log_records_create_and_convert(db, client, register_business):
    headers, payload = register_business(email="quote-audit@example.com")
    business_id = payload["user"]["business_id"]
    customer, product = _setup_customer_and_product(client, headers)
    quotation = _create_quotation(client, headers, customer["id"], product["id"])
    client.post(f"/api/quotations/{quotation['id']}/status", json={"status": "SENT"}, headers=headers)
    client.post(f"/api/quotations/{quotation['id']}/status", json={"status": "ACCEPTED"}, headers=headers)
    client.post(f"/api/quotations/{quotation['id']}/convert-to-order", headers=headers)

    actions = {
        log.action
        for log in db.query(AuditLog).filter(AuditLog.business_id == business_id, AuditLog.entity_id == quotation["id"]).all()
    }
    assert "create_quotation" in actions
    assert "change_quotation_status" in actions
    assert "convert_quotation_to_order" in actions


def test_quotation_pdf_download(client, register_business):
    headers, _ = register_business(email="quote-pdf@example.com")
    customer, product = _setup_customer_and_product(client, headers)
    quotation = _create_quotation(client, headers, customer["id"], product["id"])

    response = client.get(f"/api/quotations/{quotation['id']}/pdf", headers=headers)
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.content.startswith(b"%PDF")


def test_unknown_quotation_returns_404(client, register_business):
    headers, _ = register_business(email="quote-404@example.com")
    assert client.get(f"/api/quotations/{uuid.uuid4()}", headers=headers).status_code == 404
