def _setup_customer_and_product(client, headers, stock=20, price="15.00"):
    customer = client.post("/api/customers", json={"name": "Order Customer"}, headers=headers).json()["data"]
    product = client.post(
        "/api/products",
        json={
            "sku": "ORD-1",
            "name": "Order Widget",
            "cost_price": "5.00",
            "selling_price": price,
            "current_stock": stock,
            "minimum_stock": 2,
        },
        headers=headers,
    ).json()["data"]
    return customer, product


def _login_as(client, email, password):
    token = client.post("/api/auth/login", json={"email": email, "password": password}).json()["data"][
        "access_token"
    ]
    return {"Authorization": f"Bearer {token}"}


def test_create_order_computes_totals_from_server_side_price(client, register_business):
    headers, _ = register_business(email="owner@ordertest.com")
    customer, product = _setup_customer_and_product(client, headers, price="15.00")

    response = client.post(
        "/api/orders",
        json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 3}]},
        headers=headers,
    )
    assert response.status_code == 201
    data = response.json()["data"]
    assert data["subtotal"] == "45.00"
    assert data["total"] == "45.00"
    assert data["status"] == "PENDING"
    assert data["order_number"].startswith("ORD-")
    # Stock is untouched until the order is confirmed.
    unchanged = client.get(f"/api/products/{product['id']}", headers=headers).json()["data"]
    assert unchanged["current_stock"] == 20


def test_creating_order_creates_exactly_one_new_order_notification(client, register_business, db):
    from sqlalchemy import select

    from app.models.notification import Notification, NotificationType

    headers, payload = register_business(email="owner-notif@ordertest.com")
    customer, product = _setup_customer_and_product(client, headers)

    order = client.post(
        "/api/orders",
        json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 2}]},
        headers=headers,
    ).json()["data"]

    notifications = db.execute(
        select(Notification).where(
            Notification.type == NotificationType.NEW_ORDER,
            Notification.business_id == payload["user"]["business_id"],
        )
    ).scalars().all()
    assert len(notifications) == 1
    assert notifications[0].entity_id == order["id"]
    assert order["order_number"] in notifications[0].message


def test_failed_order_creation_does_not_create_a_notification(client, register_business, db):
    from sqlalchemy import select

    from app.models.notification import Notification, NotificationType

    headers, payload = register_business(email="owner-notif-fail@ordertest.com")
    _, product = _setup_customer_and_product(client, headers)

    response = client.post(
        "/api/orders",
        json={"customer_id": "00000000-0000-0000-0000-000000000000", "items": [{"product_id": product["id"], "quantity": 1}]},
        headers=headers,
    )
    assert response.status_code in (400, 422)

    notifications = db.execute(
        select(Notification).where(
            Notification.type == NotificationType.NEW_ORDER,
            Notification.business_id == payload["user"]["business_id"],
        )
    ).scalars().all()
    assert notifications == []


def test_confirm_order_decrements_stock_and_locks_status(client, register_business):
    headers, _ = register_business(email="owner2@ordertest.com")
    customer, product = _setup_customer_and_product(client, headers, stock=10)

    order = client.post(
        "/api/orders",
        json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 4}]},
        headers=headers,
    ).json()["data"]

    confirmed = client.post(f"/api/orders/{order['id']}/confirm", headers=headers)
    assert confirmed.status_code == 200
    assert confirmed.json()["data"]["status"] == "CONFIRMED"

    product_after = client.get(f"/api/products/{product['id']}", headers=headers).json()["data"]
    assert product_after["current_stock"] == 6

    again = client.post(f"/api/orders/{order['id']}/confirm", headers=headers)
    assert again.status_code == 409


def test_confirm_order_blocks_overselling(client, register_business):
    headers, _ = register_business(email="owner3@ordertest.com")
    customer, product = _setup_customer_and_product(client, headers, stock=2)

    order = client.post(
        "/api/orders",
        json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 5}]},
        headers=headers,
    ).json()["data"]

    response = client.post(f"/api/orders/{order['id']}/confirm", headers=headers)
    assert response.status_code == 400

    # Order must remain PENDING and stock untouched.
    order_after = client.get(f"/api/orders/{order['id']}", headers=headers).json()["data"]
    assert order_after["status"] == "PENDING"
    product_after = client.get(f"/api/products/{product['id']}", headers=headers).json()["data"]
    assert product_after["current_stock"] == 2


def test_cancelling_confirmed_order_restocks_inventory(client, register_business):
    headers, _ = register_business(email="owner4@ordertest.com")
    customer, product = _setup_customer_and_product(client, headers, stock=10)

    order = client.post(
        "/api/orders",
        json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 4}]},
        headers=headers,
    ).json()["data"]
    client.post(f"/api/orders/{order['id']}/confirm", headers=headers)

    cancelled = client.patch(f"/api/orders/{order['id']}/status", json={"status": "CANCELLED"}, headers=headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["data"]["status"] == "CANCELLED"

    product_after = client.get(f"/api/products/{product['id']}", headers=headers).json()["data"]
    assert product_after["current_stock"] == 10


def test_cancelling_pending_order_does_not_touch_inventory(client, register_business):
    headers, _ = register_business(email="owner5@ordertest.com")
    customer, product = _setup_customer_and_product(client, headers, stock=10)

    order = client.post(
        "/api/orders",
        json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 4}]},
        headers=headers,
    ).json()["data"]

    client.patch(f"/api/orders/{order['id']}/status", json={"status": "CANCELLED"}, headers=headers)

    product_after = client.get(f"/api/products/{product['id']}", headers=headers).json()["data"]
    assert product_after["current_stock"] == 10  # never decremented, never restocked


def test_illegal_status_transitions_are_rejected(client, register_business):
    headers, _ = register_business(email="owner6@ordertest.com")
    customer, product = _setup_customer_and_product(client, headers)

    order = client.post(
        "/api/orders",
        json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 1}]},
        headers=headers,
    ).json()["data"]

    # Cannot jump PENDING -> SHIPPED.
    response = client.patch(f"/api/orders/{order['id']}/status", json={"status": "SHIPPED"}, headers=headers)
    assert response.status_code == 400

    # Confirm, then cannot jump CONFIRMED -> DELIVERED.
    client.post(f"/api/orders/{order['id']}/confirm", headers=headers)
    response = client.patch(f"/api/orders/{order['id']}/status", json={"status": "DELIVERED"}, headers=headers)
    assert response.status_code == 400

    # But CONFIRMED -> PROCESSING -> SHIPPED -> DELIVERED works.
    assert client.patch(f"/api/orders/{order['id']}/status", json={"status": "PROCESSING"}, headers=headers).status_code == 200
    assert client.patch(f"/api/orders/{order['id']}/status", json={"status": "SHIPPED"}, headers=headers).status_code == 200
    assert client.patch(f"/api/orders/{order['id']}/status", json={"status": "DELIVERED"}, headers=headers).status_code == 200


def test_editing_order_only_allowed_while_pending(client, register_business):
    headers, _ = register_business(email="owner7@ordertest.com")
    customer, product = _setup_customer_and_product(client, headers, stock=10)

    order = client.post(
        "/api/orders",
        json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 1}]},
        headers=headers,
    ).json()["data"]

    editable = client.put(f"/api/orders/{order['id']}", json={"notes": "updated"}, headers=headers)
    assert editable.status_code == 200

    client.post(f"/api/orders/{order['id']}/confirm", headers=headers)

    locked = client.put(f"/api/orders/{order['id']}", json={"notes": "too late"}, headers=headers)
    assert locked.status_code == 409


def test_employee_can_create_and_update_status_but_not_edit_order(client, register_business):
    owner_headers, _ = register_business(email="owner8@ordertest.com")
    customer, product = _setup_customer_and_product(client, owner_headers, stock=10)

    employee = client.post(
        "/api/users",
        json={"full_name": "Employee", "email": "employee8@ordertest.com", "role": "EMPLOYEE"},
        headers=owner_headers,
    ).json()["data"]
    employee_headers = _login_as(client, "employee8@ordertest.com", employee["temporary_password"])

    order = client.post(
        "/api/orders",
        json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 1}]},
        headers=employee_headers,
    )
    assert order.status_code == 201
    order_id = order.json()["data"]["id"]

    confirmed = client.post(f"/api/orders/{order_id}/confirm", headers=employee_headers)
    assert confirmed.status_code == 200

    edit_attempt = client.put(f"/api/orders/{order_id}", json={"notes": "x"}, headers=employee_headers)
    assert edit_attempt.status_code == 403


def test_tenant_isolation_for_orders(client, register_business):
    headers_a, _ = register_business(business_name="Orders A", email="ownera@orderisolation.com")
    headers_b, _ = register_business(business_name="Orders B", email="ownerb@orderisolation.com")
    customer_b, product_b = _setup_customer_and_product(client, headers_b)

    order_b = client.post(
        "/api/orders",
        json={"customer_id": customer_b["id"], "items": [{"product_id": product_b["id"], "quantity": 1}]},
        headers=headers_b,
    ).json()["data"]

    assert client.get(f"/api/orders/{order_b['id']}", headers=headers_a).status_code == 404
    assert client.post(f"/api/orders/{order_b['id']}/confirm", headers=headers_a).status_code == 404

    # Business A cannot even place an order against Business B's customer/product ids.
    cross_tenant = client.post(
        "/api/orders",
        json={"customer_id": customer_b["id"], "items": [{"product_id": product_b["id"], "quantity": 1}]},
        headers=headers_a,
    )
    assert cross_tenant.status_code == 422
