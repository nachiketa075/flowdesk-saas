import uuid


def _customer_order(client, headers, *, price="100.00"):
    marker = uuid.uuid4().hex[:8]
    customer = client.post("/api/customers", json={"name": "Detail Customer"}, headers=headers).json()["data"]
    product = client.post("/api/products", json={
        "sku": f"DET-{marker}", "name": "Detail Product", "cost_price": "20.00",
        "selling_price": price, "current_stock": 10, "minimum_stock": 1,
    }, headers=headers).json()["data"]
    order = client.post("/api/orders", json={
        "customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 1}],
    }, headers=headers).json()["data"]
    client.post(f"/api/orders/{order['id']}/confirm", headers=headers)
    return customer, order


def test_customer_summary_and_paginated_order_history_are_real(client, register_business):
    headers, _ = register_business(email="detail-summary@example.com")
    customer, order = _customer_order(client, headers)
    invoice = client.post("/api/invoices", json={"order_id": order["id"]}, headers=headers).json()["data"]
    client.post(f"/api/invoices/{invoice['id']}/issue", headers=headers)
    client.post("/api/payments", json={"order_id": order["id"], "amount": "40.00", "method": "CASH"}, headers=headers)

    summary = client.get(f"/api/customers/{customer['id']}/summary", headers=headers)
    assert summary.status_code == 200
    assert summary.json()["data"] == {"total_paid": "40.00", "outstanding_balance": "60.00", "total_orders": 1, "currency": "USD"}

    history = client.get(f"/api/customers/{customer['id']}/orders?page=1&page_size=1", headers=headers)
    assert history.status_code == 200
    assert history.json()["data"][0]["id"] == order["id"]
    assert history.json()["meta"]["total"] == 1


def test_customer_detail_data_empty_and_tenant_scoped(client, register_business):
    headers_a, _ = register_business(email="detail-a@example.com")
    headers_b, _ = register_business(email="detail-b@example.com")
    customer_b = client.post("/api/customers", json={"name": "Tenant B"}, headers=headers_b).json()["data"]
    customer_a = client.post("/api/customers", json={"name": "Tenant A"}, headers=headers_a).json()["data"]

    summary = client.get(f"/api/customers/{customer_a['id']}/summary", headers=headers_a).json()["data"]
    assert summary["total_paid"] == "0.00"
    assert summary["outstanding_balance"] == "0.00"
    assert summary["total_orders"] == 0
    assert client.get(f"/api/customers/{customer_a['id']}/orders", headers=headers_a).json()["data"] == []
    assert client.get(f"/api/customers/{customer_b['id']}/summary", headers=headers_a).status_code == 404
    assert client.get(f"/api/customers/{customer_b['id']}/orders", headers=headers_a).status_code == 404
