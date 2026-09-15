import uuid


def _login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['data']['access_token']}"}


def _setup_supplier_and_product(client, headers, *, marker=None, cost_price="40.00", stock=10):
    marker = marker or uuid.uuid4().hex[:8]
    supplier = client.post(
        "/api/suppliers", json={"name": f"PO Supplier {marker}"}, headers=headers,
    ).json()["data"]
    product = client.post(
        "/api/products",
        json={
            "sku": f"PO-{marker}", "name": f"PO Widget {marker}",
            "cost_price": cost_price, "selling_price": "99.00", "current_stock": stock, "minimum_stock": 1,
        },
        headers=headers,
    ).json()["data"]
    return supplier, product


def _create_po(client, headers, supplier_id, product_id, **overrides):
    payload = {
        "supplier_id": supplier_id,
        "items": [{"product_id": product_id, "quantity_ordered": 10, "unit_cost": "40.00"}],
        "discount": "5.00", "tax": "2.00",
        **overrides,
    }
    response = client.post("/api/purchase-orders", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()["data"]


def _mark_ordered(client, headers, po_id):
    response = client.post(f"/api/purchase-orders/{po_id}/order", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()["data"]


def _receive(client, headers, po_id, items):
    return client.post(f"/api/purchase-orders/{po_id}/receive", json={"items": items}, headers=headers)


def test_create_purchase_order_computes_totals(client, register_business):
    headers, _ = register_business(email="po-create@example.com")
    supplier, product = _setup_supplier_and_product(client, headers)

    po = _create_po(client, headers, supplier["id"], product["id"])
    # subtotal = 40*10 = 400; total = 400 - 5 + 2 = 397
    assert po["subtotal"] == "400.00"
    assert po["total"] == "397.00"
    assert po["status"] == "DRAFT"
    assert po["purchase_order_number"].startswith("PO-")
    assert po["currency"] == "USD"
    assert po["items"][0]["product_name"] == product["name"]
    assert po["items"][0]["sku"] == product["sku"]
    assert po["items"][0]["quantity_received"] == 0
    assert po["items"][0]["line_total"] == "400.00"


def test_purchase_order_defaults_unit_cost_to_product_cost_price(client, register_business):
    headers, _ = register_business(email="po-default-cost@example.com")
    supplier, product = _setup_supplier_and_product(client, headers, cost_price="12.50")

    po = _create_po(
        client, headers, supplier["id"], product["id"],
        items=[{"product_id": product["id"], "quantity_ordered": 4}],
        discount="0.00", tax="0.00",
    )
    assert po["items"][0]["unit_cost"] == "12.50"
    assert po["total"] == "50.00"


def test_purchase_order_snapshots_product_even_if_product_later_changes(client, register_business):
    headers, _ = register_business(email="po-snapshot@example.com")
    supplier, product = _setup_supplier_and_product(client, headers)
    po = _create_po(client, headers, supplier["id"], product["id"])

    client.put(
        f"/api/products/{product['id']}",
        json={"name": "Renamed", "sku": product["sku"], "cost_price": "999.00", "selling_price": "99.00", "current_stock": 10, "minimum_stock": 1},
        headers=headers,
    )

    refetched = client.get(f"/api/purchase-orders/{po['id']}", headers=headers).json()["data"]
    assert refetched["items"][0]["product_name"] == product["name"]
    assert refetched["items"][0]["unit_cost"] == "40.00"


def test_creating_po_does_not_touch_stock(client, register_business):
    headers, _ = register_business(email="po-stock-create@example.com")
    supplier, product = _setup_supplier_and_product(client, headers, stock=10)
    _create_po(client, headers, supplier["id"], product["id"])

    refetched = client.get(f"/api/products/{product['id']}", headers=headers).json()["data"]
    assert refetched["current_stock"] == 10


def test_list_purchase_orders_pagination_search_and_filters(client, register_business):
    headers, _ = register_business(email="po-list@example.com")
    supplier, product = _setup_supplier_and_product(client, headers)
    for _ in range(3):
        _create_po(client, headers, supplier["id"], product["id"])

    page1 = client.get("/api/purchase-orders?page=1&page_size=2", headers=headers).json()
    assert len(page1["data"]) == 2
    assert page1["meta"]["total"] == 3

    by_supplier_name = client.get(f"/api/purchase-orders?search={supplier['name']}", headers=headers).json()
    assert len(by_supplier_name["data"]) == 3

    by_supplier_id = client.get(f"/api/purchase-orders?supplier_id={supplier['id']}", headers=headers).json()
    assert len(by_supplier_id["data"]) == 3

    draft_only = client.get("/api/purchase-orders?status=DRAFT", headers=headers).json()["data"]
    ordered_only = client.get("/api/purchase-orders?status=ORDERED", headers=headers).json()["data"]
    assert len(draft_only) == 3
    assert ordered_only == []


def test_only_draft_purchase_orders_are_editable(client, register_business):
    headers, _ = register_business(email="po-edit@example.com")
    supplier, product = _setup_supplier_and_product(client, headers)
    po = _create_po(client, headers, supplier["id"], product["id"])

    edit_draft = client.patch(f"/api/purchase-orders/{po['id']}", json={"notes": "updated"}, headers=headers)
    assert edit_draft.status_code == 200
    assert edit_draft.json()["data"]["notes"] == "updated"

    _mark_ordered(client, headers, po["id"])
    edit_ordered = client.patch(f"/api/purchase-orders/{po['id']}", json={"notes": "blocked"}, headers=headers)
    assert edit_ordered.status_code == 409


def test_mark_ordered_requires_draft(client, register_business):
    headers, _ = register_business(email="po-mark-ordered@example.com")
    supplier, product = _setup_supplier_and_product(client, headers)
    po = _create_po(client, headers, supplier["id"], product["id"])

    first = _mark_ordered(client, headers, po["id"])
    assert first["status"] == "ORDERED"

    second = client.post(f"/api/purchase-orders/{po['id']}/order", headers=headers)
    assert second.status_code == 409


def test_partial_then_full_receipt_updates_status_and_stock(client, register_business):
    headers, _ = register_business(email="po-receive@example.com")
    supplier, product = _setup_supplier_and_product(client, headers, stock=5)
    po = _create_po(
        client, headers, supplier["id"], product["id"],
        items=[{"product_id": product["id"], "quantity_ordered": 10, "unit_cost": "40.00"}],
    )
    _mark_ordered(client, headers, po["id"])
    item_id = po["items"][0]["id"]

    partial = _receive(client, headers, po["id"], [{"item_id": item_id, "quantity": 6}])
    assert partial.status_code == 200, partial.text
    partial_data = partial.json()["data"]
    assert partial_data["status"] == "PARTIALLY_RECEIVED"
    assert partial_data["items"][0]["quantity_received"] == 6

    stock_after_partial = client.get(f"/api/products/{product['id']}", headers=headers).json()["data"]
    assert stock_after_partial["current_stock"] == 11  # 5 + 6

    full = _receive(client, headers, po["id"], [{"item_id": item_id, "quantity": 4}])
    assert full.status_code == 200, full.text
    full_data = full.json()["data"]
    assert full_data["status"] == "RECEIVED"
    assert full_data["items"][0]["quantity_received"] == 10

    stock_after_full = client.get(f"/api/products/{product['id']}", headers=headers).json()["data"]
    assert stock_after_full["current_stock"] == 15  # 5 + 10


def test_receiving_creates_inventory_transaction(client, register_business):
    headers, _ = register_business(email="po-inventory-tx@example.com")
    supplier, product = _setup_supplier_and_product(client, headers, stock=0)
    po = _create_po(client, headers, supplier["id"], product["id"])
    _mark_ordered(client, headers, po["id"])
    item_id = po["items"][0]["id"]

    _receive(client, headers, po["id"], [{"item_id": item_id, "quantity": 10}])

    transactions = client.get(f"/api/inventory?product_id={product['id']}", headers=headers).json()["data"]
    assert len(transactions) == 1
    tx = transactions[0]
    assert tx["type"] == "RECEIVED"
    assert tx["quantity"] == 10
    assert tx["resulting_stock"] == 10
    assert tx["reference_type"] == "purchase_order"
    assert tx["reference_id"] == po["id"]


def test_over_receipt_is_rejected(client, register_business):
    headers, _ = register_business(email="po-over-receive@example.com")
    supplier, product = _setup_supplier_and_product(client, headers)
    po = _create_po(
        client, headers, supplier["id"], product["id"],
        items=[{"product_id": product["id"], "quantity_ordered": 10, "unit_cost": "40.00"}],
    )
    _mark_ordered(client, headers, po["id"])
    item_id = po["items"][0]["id"]

    over = _receive(client, headers, po["id"], [{"item_id": item_id, "quantity": 11}])
    assert over.status_code == 400

    # Partially receive, then try to over-receive the remainder.
    _receive(client, headers, po["id"], [{"item_id": item_id, "quantity": 7}])
    over_remaining = _receive(client, headers, po["id"], [{"item_id": item_id, "quantity": 4}])
    assert over_remaining.status_code == 400

    stock_after = client.get(f"/api/products/{product['id']}", headers=headers).json()["data"]
    assert stock_after["current_stock"] == 17  # 10 initial + 7 received, over-receipt rejected


def test_cannot_receive_against_draft_or_terminal_states(client, register_business):
    headers, _ = register_business(email="po-invalid-receive@example.com")
    supplier, product = _setup_supplier_and_product(client, headers)
    po = _create_po(client, headers, supplier["id"], product["id"])
    item_id = po["items"][0]["id"]

    draft_receive = _receive(client, headers, po["id"], [{"item_id": item_id, "quantity": 1}])
    assert draft_receive.status_code == 409

    _mark_ordered(client, headers, po["id"])
    _receive(client, headers, po["id"], [{"item_id": item_id, "quantity": 10}])  # fully receive -> RECEIVED

    received_again = _receive(client, headers, po["id"], [{"item_id": item_id, "quantity": 1}])
    assert received_again.status_code == 409


def test_duplicate_item_in_single_receive_request_rejected(client, register_business):
    headers, _ = register_business(email="po-dup-receive@example.com")
    supplier, product = _setup_supplier_and_product(client, headers)
    po = _create_po(client, headers, supplier["id"], product["id"])
    _mark_ordered(client, headers, po["id"])
    item_id = po["items"][0]["id"]

    response = _receive(client, headers, po["id"], [{"item_id": item_id, "quantity": 3}, {"item_id": item_id, "quantity": 3}])
    assert response.status_code == 422


def test_cancel_draft_purchase_order(client, register_business):
    headers, _ = register_business(email="po-cancel-draft@example.com")
    supplier, product = _setup_supplier_and_product(client, headers)
    po = _create_po(client, headers, supplier["id"], product["id"])

    response = client.post(f"/api/purchase-orders/{po['id']}/cancel", headers=headers)
    assert response.status_code == 200
    assert response.json()["data"]["status"] == "CANCELLED"


def test_cancel_ordered_purchase_order_with_no_receipts(client, register_business):
    headers, _ = register_business(email="po-cancel-ordered@example.com")
    supplier, product = _setup_supplier_and_product(client, headers)
    po = _create_po(client, headers, supplier["id"], product["id"])
    _mark_ordered(client, headers, po["id"])

    response = client.post(f"/api/purchase-orders/{po['id']}/cancel", headers=headers)
    assert response.status_code == 200
    assert response.json()["data"]["status"] == "CANCELLED"


def test_cannot_cancel_after_partial_receipt(client, register_business):
    headers, _ = register_business(email="po-cancel-partial@example.com")
    supplier, product = _setup_supplier_and_product(client, headers)
    po = _create_po(client, headers, supplier["id"], product["id"])
    _mark_ordered(client, headers, po["id"])
    item_id = po["items"][0]["id"]
    _receive(client, headers, po["id"], [{"item_id": item_id, "quantity": 1}])

    # Status has already moved on to PARTIALLY_RECEIVED, so this is a state
    # conflict (409) -- the PO is simply no longer in a cancellable status.
    response = client.post(f"/api/purchase-orders/{po['id']}/cancel", headers=headers)
    assert response.status_code == 409


def test_cannot_cancel_after_full_receipt(client, register_business):
    headers, _ = register_business(email="po-cancel-full@example.com")
    supplier, product = _setup_supplier_and_product(client, headers)
    po = _create_po(client, headers, supplier["id"], product["id"])
    _mark_ordered(client, headers, po["id"])
    item_id = po["items"][0]["id"]
    _receive(client, headers, po["id"], [{"item_id": item_id, "quantity": 10}])

    # RECEIVED is terminal -- also a 409 state conflict, not a 400 rule violation.
    response = client.post(f"/api/purchase-orders/{po['id']}/cancel", headers=headers)
    assert response.status_code == 409


def test_terminal_states_reject_further_actions(client, register_business):
    headers, _ = register_business(email="po-terminal@example.com")
    supplier, product = _setup_supplier_and_product(client, headers)
    po = _create_po(client, headers, supplier["id"], product["id"])
    client.post(f"/api/purchase-orders/{po['id']}/cancel", headers=headers)

    assert client.post(f"/api/purchase-orders/{po['id']}/order", headers=headers).status_code == 409
    assert client.patch(f"/api/purchase-orders/{po['id']}", json={"notes": "x"}, headers=headers).status_code == 409
    item_id = po["items"][0]["id"]
    assert _receive(client, headers, po["id"], [{"item_id": item_id, "quantity": 1}]).status_code == 409


def test_purchase_order_requires_authentication(client):
    assert client.get("/api/purchase-orders").status_code == 401


def test_purchase_order_rbac_enforced_server_side(client, register_business):
    owner_headers, _ = register_business(email="po-rbac@example.com")
    supplier, product = _setup_supplier_and_product(client, owner_headers)
    employee = client.post(
        "/api/users", json={"full_name": "Employee", "email": "po-employee@example.com", "role": "EMPLOYEE"}, headers=owner_headers,
    ).json()["data"]
    employee_headers = _login(client, "po-employee@example.com", employee["temporary_password"])

    assert client.get("/api/purchase-orders", headers=employee_headers).status_code == 403
    assert client.post(
        "/api/purchase-orders",
        json={"supplier_id": supplier["id"], "items": [{"product_id": product["id"], "quantity_ordered": 1}]},
        headers=employee_headers,
    ).status_code == 403


def test_manager_has_full_purchase_order_access(client, register_business):
    owner_headers, _ = register_business(email="po-manager@example.com")
    supplier, product = _setup_supplier_and_product(client, owner_headers)
    manager = client.post(
        "/api/users", json={"full_name": "Manager", "email": "po-manager-user@example.com", "role": "MANAGER"}, headers=owner_headers,
    ).json()["data"]
    manager_headers = _login(client, "po-manager-user@example.com", manager["temporary_password"])

    po = _create_po(client, manager_headers, supplier["id"], product["id"])
    _mark_ordered(client, manager_headers, po["id"])
    item_id = po["items"][0]["id"]
    received = _receive(client, manager_headers, po["id"], [{"item_id": item_id, "quantity": 10}])
    assert received.status_code == 200


def test_purchase_order_tenant_isolation(client, register_business):
    headers_a, _ = register_business(business_name="PO Tenant A", email="po-tenant-a@example.com")
    headers_b, _ = register_business(business_name="PO Tenant B", email="po-tenant-b@example.com")
    supplier_b, product_b = _setup_supplier_and_product(client, headers_b)
    po_b = _create_po(client, headers_b, supplier_b["id"], product_b["id"])

    assert client.get(f"/api/purchase-orders/{po_b['id']}", headers=headers_a).status_code == 404
    assert client.patch(f"/api/purchase-orders/{po_b['id']}", json={"notes": "hack"}, headers=headers_a).status_code == 404
    assert client.post(f"/api/purchase-orders/{po_b['id']}/order", headers=headers_a).status_code == 404
    assert client.post(f"/api/purchase-orders/{po_b['id']}/cancel", headers=headers_a).status_code == 404
    item_id = po_b["items"][0]["id"]
    assert _receive(client, headers_a, po_b["id"], [{"item_id": item_id, "quantity": 1}]).status_code == 404
    assert client.get("/api/purchase-orders", headers=headers_a).json()["data"] == []


def test_purchase_order_rejects_cross_tenant_supplier_and_product(client, register_business):
    headers_a, _ = register_business(business_name="Cross PO Tenant A", email="po-cross-a@example.com")
    headers_b, _ = register_business(business_name="Cross PO Tenant B", email="po-cross-b@example.com")
    supplier_b, product_b = _setup_supplier_and_product(client, headers_b)
    supplier_a, product_a = _setup_supplier_and_product(client, headers_a)

    wrong_supplier = client.post(
        "/api/purchase-orders",
        json={"supplier_id": supplier_b["id"], "items": [{"product_id": product_a["id"], "quantity_ordered": 1}]},
        headers=headers_a,
    )
    assert wrong_supplier.status_code == 422

    wrong_product = client.post(
        "/api/purchase-orders",
        json={"supplier_id": supplier_a["id"], "items": [{"product_id": product_b["id"], "quantity_ordered": 1}]},
        headers=headers_a,
    )
    assert wrong_product.status_code == 422


def test_audit_log_records_lifecycle_actions(db, client, register_business):
    from app.models.audit_log import AuditLog

    headers, payload = register_business(email="po-audit@example.com")
    business_id = payload["user"]["business_id"]
    supplier, product = _setup_supplier_and_product(client, headers)
    po = _create_po(client, headers, supplier["id"], product["id"])
    _mark_ordered(client, headers, po["id"])
    item_id = po["items"][0]["id"]
    _receive(client, headers, po["id"], [{"item_id": item_id, "quantity": 10}])

    actions = {
        log.action
        for log in db.query(AuditLog).filter(AuditLog.business_id == business_id, AuditLog.entity_id == po["id"]).all()
    }
    assert "create_purchase_order" in actions
    assert "order_purchase_order" in actions
    assert "receive_purchase_order" in actions


def test_purchase_order_pdf_download(client, register_business):
    headers, _ = register_business(email="po-pdf@example.com")
    supplier, product = _setup_supplier_and_product(client, headers)
    po = _create_po(client, headers, supplier["id"], product["id"])

    response = client.get(f"/api/purchase-orders/{po['id']}/pdf", headers=headers)
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.content.startswith(b"%PDF")


def test_unknown_purchase_order_returns_404(client, register_business):
    headers, _ = register_business(email="po-404@example.com")
    assert client.get(f"/api/purchase-orders/{uuid.uuid4()}", headers=headers).status_code == 404
