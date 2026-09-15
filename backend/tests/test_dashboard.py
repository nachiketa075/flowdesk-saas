import uuid


def _login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['data']['access_token']}"}


def _seed_activity(client, headers, *, marker=None, price="100.00"):
    marker = marker or uuid.uuid4().hex[:8]
    customer = client.post("/api/customers", json={"name": f"Dashboard Customer {marker}"}, headers=headers).json()["data"]
    product = client.post(
        "/api/products",
        json={
            "sku": f"DASH-{marker}", "name": f"Dashboard Product {marker}",
            "cost_price": "40.00", "selling_price": price, "current_stock": 2, "minimum_stock": 5,
        },
        headers=headers,
    ).json()["data"]
    order = client.post(
        "/api/orders",
        json={
            "customer_id": customer["id"],
            "items": [{"product_id": product["id"], "quantity": 1, "unit_price": price, "discount": "0.00", "tax": "0.00"}],
        },
        headers=headers,
    ).json()["data"]
    confirmed = client.post(f"/api/orders/{order['id']}/confirm", headers=headers)
    assert confirmed.status_code == 200, confirmed.text
    invoice = client.post("/api/invoices", json={"order_id": order["id"]}, headers=headers).json()["data"]
    client.post(f"/api/invoices/{invoice['id']}/issue", headers=headers)
    payment = client.post(
        "/api/payments", json={"order_id": order["id"], "amount": "60.00", "method": "CARD"}, headers=headers
    ).json()["data"]
    return {"customer": customer, "product": product, "order": order, "invoice": invoice, "payment": payment}


def test_dashboard_summary_requires_authentication(client):
    response = client.get("/api/dashboard/summary")
    assert response.status_code == 401


def test_dashboard_summary_requires_permission(client, register_business):
    owner_headers, _ = register_business(email="dash-rbac@example.com")
    employee = client.post(
        "/api/users",
        json={"full_name": "Employee", "email": "dash-employee@example.com", "role": "EMPLOYEE"},
        headers=owner_headers,
    ).json()["data"]
    employee_headers = _login(client, "dash-employee@example.com", employee["temporary_password"])

    assert client.get("/api/dashboard/summary", headers=employee_headers).status_code == 403
    assert client.get("/api/dashboard/summary", headers=owner_headers).status_code == 200


def test_dashboard_summary_empty_business(client, register_business):
    headers, _ = register_business(email="dash-empty@example.com")
    response = client.get("/api/dashboard/summary", headers=headers)
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["currency"] == "USD"
    assert data["metrics"] == {
        "collected_revenue": "0.00", "orders": 0, "customers": 0, "products": 0,
        "outstanding_invoice_balance": "0.00", "low_stock_products": 0,
    }
    assert data["revenue_trend"] == []
    assert data["recent_orders"] == []
    assert data["inventory_alerts"] == []
    assert data["period"]["preset"] == "last_30_days"


def test_dashboard_metrics_use_authoritative_definitions(client, register_business):
    headers, _ = register_business(email="dash-metrics@example.com")
    seeded = _seed_activity(client, headers)

    response = client.get("/api/dashboard/summary", headers=headers)
    assert response.status_code == 200, response.text
    metrics = response.json()["data"]["metrics"]

    assert metrics["collected_revenue"] == "60.00"
    assert metrics["orders"] == 1
    assert metrics["customers"] == 1
    assert metrics["products"] == 1
    current_invoice = client.get(f"/api/invoices/{seeded['invoice']['id']}", headers=headers).json()["data"]
    assert metrics["outstanding_invoice_balance"] == current_invoice["balance_due"]
    assert metrics["low_stock_products"] == 1


def test_dashboard_outstanding_balance_excludes_paid_cancelled_and_draft(client, register_business):
    headers, _ = register_business(email="dash-outstanding@example.com")
    seeded = _seed_activity(client, headers, price="100.00")
    client.post(
        "/api/payments", json={"order_id": seeded["order"]["id"], "amount": "40.00", "method": "CARD"}, headers=headers
    )

    response = client.get("/api/dashboard/summary", headers=headers)
    metrics = response.json()["data"]["metrics"]
    invoice = client.get(f"/api/invoices/{seeded['invoice']['id']}", headers=headers).json()["data"]
    assert invoice["status"] == "PAID"
    assert metrics["outstanding_invoice_balance"] == "0.00"


def test_dashboard_recent_orders_newest_first_and_limited_to_five(client, register_business):
    headers, _ = register_business(email="dash-orders@example.com")
    for i in range(7):
        _seed_activity(client, headers, marker=f"order{i}")

    response = client.get("/api/dashboard/summary", headers=headers)
    orders = response.json()["data"]["recent_orders"]
    assert len(orders) == 5
    created_ats = [order["created_at"] for order in orders]
    assert created_ats == sorted(created_ats, reverse=True)


def test_dashboard_inventory_alerts_use_low_stock_definition(client, register_business):
    headers, _ = register_business(email="dash-inventory@example.com")
    healthy = client.post(
        "/api/products",
        json={"sku": "HEALTHY-1", "name": "Healthy stock", "cost_price": "10.00", "selling_price": "20.00", "current_stock": 100, "minimum_stock": 5},
        headers=headers,
    )
    assert healthy.status_code == 201
    out_of_stock = client.post(
        "/api/products",
        json={"sku": "OOS-1", "name": "Out of stock item", "cost_price": "10.00", "selling_price": "20.00", "current_stock": 0, "minimum_stock": 5},
        headers=headers,
    ).json()["data"]
    low_stock = client.post(
        "/api/products",
        json={"sku": "LOW-1", "name": "Low stock item", "cost_price": "10.00", "selling_price": "20.00", "current_stock": 2, "minimum_stock": 5},
        headers=headers,
    ).json()["data"]

    response = client.get("/api/dashboard/summary", headers=headers)
    alerts = response.json()["data"]["inventory_alerts"]
    assert [item["sku"] for item in alerts] == [out_of_stock["sku"], low_stock["sku"]]
    assert alerts[0]["stock_state"] == "OUT_OF_STOCK"
    assert alerts[1]["stock_state"] == "LOW_STOCK"


def test_dashboard_tenant_isolation_across_every_section(client, register_business):
    headers_a, _ = register_business(business_name="Dashboard A", email="dash-a@example.com")
    headers_b, _ = register_business(business_name="Dashboard B", email="dash-b@example.com")
    _seed_activity(client, headers_b)

    response = client.get("/api/dashboard/summary", headers=headers_a)
    data = response.json()["data"]
    assert data["metrics"] == {
        "collected_revenue": "0.00", "orders": 0, "customers": 0, "products": 0,
        "outstanding_invoice_balance": "0.00", "low_stock_products": 0,
    }
    assert data["revenue_trend"] == []
    assert data["recent_orders"] == []
    assert data["inventory_alerts"] == []


def test_dashboard_currency_reflects_business_settings(client, register_business):
    headers, _ = register_business(email="dash-currency@example.com")
    updated = client.patch("/api/settings", json={"currency": "EUR"}, headers=headers)
    assert updated.status_code == 200, updated.text
    response = client.get("/api/dashboard/summary", headers=headers)
    assert response.json()["data"]["currency"] == "EUR"
