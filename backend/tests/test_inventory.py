def _create_product(client, headers, **overrides):
    payload = {
        "sku": "INV-1",
        "name": "Test Widget",
        "cost_price": "5.00",
        "selling_price": "15.00",
        "current_stock": 20,
        "minimum_stock": 5,
    }
    payload.update(overrides)
    response = client.post("/api/products", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()["data"]


def test_manual_received_increases_stock(client, register_business):
    headers, _ = register_business(email="owner@invtest.com")
    product = _create_product(client, headers)

    response = client.post(
        "/api/inventory",
        json={"product_id": product["id"], "type": "RECEIVED", "quantity_delta": 30, "note": "Restock"},
        headers=headers,
    )
    assert response.status_code == 201
    assert response.json()["data"]["resulting_stock"] == 50

    refreshed = client.get(f"/api/products/{product['id']}", headers=headers).json()["data"]
    assert refreshed["current_stock"] == 50


def test_adjustment_cannot_take_stock_negative(client, register_business):
    headers, _ = register_business(email="owner2@invtest.com")
    product = _create_product(client, headers, current_stock=5)

    response = client.post(
        "/api/inventory",
        json={"product_id": product["id"], "type": "ADJUSTED", "quantity_delta": -10},
        headers=headers,
    )
    assert response.status_code == 400

    refreshed = client.get(f"/api/products/{product['id']}", headers=headers).json()["data"]
    assert refreshed["current_stock"] == 5  # unchanged


def test_sold_type_cannot_be_recorded_manually(client, register_business):
    headers, _ = register_business(email="owner3@invtest.com")
    product = _create_product(client, headers)

    response = client.post(
        "/api/inventory",
        json={"product_id": product["id"], "type": "SOLD", "quantity_delta": -1},
        headers=headers,
    )
    assert response.status_code == 422


def test_low_stock_notification_created_when_crossing_threshold(client, register_business, db):
    from sqlalchemy import select

    from app.models.notification import Notification, NotificationType

    headers, _ = register_business(email="owner4@invtest.com")
    product = _create_product(client, headers, current_stock=10, minimum_stock=5)

    # Drops to 4, at/below the minimum of 5 -- should notify.
    response = client.post(
        "/api/inventory",
        json={"product_id": product["id"], "type": "ADJUSTED", "quantity_delta": -6},
        headers=headers,
    )
    assert response.status_code == 201

    notifications = db.execute(
        select(Notification).where(Notification.type == NotificationType.LOW_STOCK)
    ).scalars().all()
    assert any(n.entity_id == product["id"] for n in notifications)


def test_low_stock_notification_not_duplicated_while_already_below_minimum(client, register_business, db):
    from sqlalchemy import select

    from app.models.notification import Notification, NotificationType

    headers, _ = register_business(email="owner5@invtest.com")
    product = _create_product(client, headers, current_stock=10, minimum_stock=5)

    client.post(
        "/api/inventory",
        json={"product_id": product["id"], "type": "ADJUSTED", "quantity_delta": -6},
        headers=headers,
    )
    client.post(
        "/api/inventory",
        json={"product_id": product["id"], "type": "ADJUSTED", "quantity_delta": -1},
        headers=headers,
    )

    notifications = db.execute(
        select(Notification).where(
            Notification.type == NotificationType.LOW_STOCK, Notification.entity_id == product["id"]
        )
    ).scalars().all()
    assert len(notifications) == 1


def test_low_stock_notification_recreated_after_recovery_and_redrop(client, register_business, db):
    from sqlalchemy import select

    from app.models.notification import Notification, NotificationType

    headers, _ = register_business(email="owner4b@invtest.com")
    product = _create_product(client, headers, current_stock=10, minimum_stock=5)

    # First crossing: 10 -> 4, at/below minimum -- notifies.
    client.post(
        "/api/inventory",
        json={"product_id": product["id"], "type": "ADJUSTED", "quantity_delta": -6},
        headers=headers,
    )
    # Recovers well above the minimum.
    client.post(
        "/api/inventory",
        json={"product_id": product["id"], "type": "RECEIVED", "quantity_delta": 20},
        headers=headers,
    )
    # Second crossing: 24 -> 3 -- should notify again since it was above minimum in between.
    client.post(
        "/api/inventory",
        json={"product_id": product["id"], "type": "ADJUSTED", "quantity_delta": -21},
        headers=headers,
    )

    notifications = db.execute(
        select(Notification).where(
            Notification.type == NotificationType.LOW_STOCK, Notification.entity_id == product["id"]
        )
    ).scalars().all()
    assert len(notifications) == 2


def test_low_stock_notification_has_correct_tenant_and_is_isolated(client, register_business):
    headers_a, payload_a = register_business(business_name="Inv A", email="invtenant-a@example.com")
    headers_b, payload_b = register_business(business_name="Inv B", email="invtenant-b@example.com")

    product = _create_product(client, headers_a, current_stock=10, minimum_stock=5)
    client.post(
        "/api/inventory",
        json={"product_id": product["id"], "type": "ADJUSTED", "quantity_delta": -6},
        headers=headers_a,
    )

    notifications_a = client.get("/api/notifications", headers=headers_a).json()["data"]
    assert any(n["entity_id"] == product["id"] and n["type"] == "LOW_STOCK" for n in notifications_a)

    notifications_b = client.get("/api/notifications", headers=headers_b).json()["data"]
    assert not any(n["entity_id"] == product["id"] for n in notifications_b)
    assert payload_a["user"]["business_id"] != payload_b["user"]["business_id"]


def test_transaction_history_lists_newest_first(client, register_business):
    headers, _ = register_business(email="owner6@invtest.com")
    product = _create_product(client, headers, current_stock=100)

    client.post("/api/inventory", json={"product_id": product["id"], "type": "RECEIVED", "quantity_delta": 5}, headers=headers)
    client.post("/api/inventory", json={"product_id": product["id"], "type": "ADJUSTED", "quantity_delta": -3}, headers=headers)

    history = client.get(f"/api/inventory/products/{product['id']}/transactions", headers=headers).json()["data"]
    assert [h["type"] for h in history] == ["ADJUSTED", "RECEIVED"]


def test_employee_cannot_adjust_inventory(client, register_business):
    owner_headers, _ = register_business(email="owner7@invtest.com")
    product = _create_product(client, owner_headers)

    employee = client.post(
        "/api/users",
        json={"full_name": "Employee", "email": "employee7@invtest.com", "role": "EMPLOYEE"},
        headers=owner_headers,
    ).json()["data"]
    login = client.post(
        "/api/auth/login", json={"email": "employee7@invtest.com", "password": employee["temporary_password"]}
    )
    employee_headers = {"Authorization": f"Bearer {login.json()['data']['access_token']}"}

    response = client.post(
        "/api/inventory",
        json={"product_id": product["id"], "type": "RECEIVED", "quantity_delta": 5},
        headers=employee_headers,
    )
    assert response.status_code == 403
