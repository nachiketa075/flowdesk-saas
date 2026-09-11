def _create_order(client, headers, quantity=2, price="25.00"):
    import uuid

    customer = client.post("/api/customers", json={"name": "Payer"}, headers=headers).json()["data"]
    product = client.post(
        "/api/products",
        json={
            "sku": f"PAY-{uuid.uuid4().hex[:8]}",
            "name": "Payment Widget",
            "cost_price": "5.00",
            "selling_price": price,
            "current_stock": 20,
            "minimum_stock": 2,
        },
        headers=headers,
    ).json()["data"]
    order = client.post(
        "/api/orders",
        json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": quantity}]},
        headers=headers,
    ).json()["data"]
    return order


def test_full_payment_marks_order_paid(client, register_business):
    headers, _ = register_business(email="owner@paytest.com")
    order = _create_order(client, headers, quantity=2, price="25.00")  # total = 50.00

    response = client.post(
        "/api/payments",
        json={"order_id": order["id"], "amount": "50.00", "method": "CASH"},
        headers=headers,
    )
    assert response.status_code == 201
    assert response.json()["data"]["status"] == "COMPLETED"

    order_after = client.get(f"/api/orders/{order['id']}", headers=headers).json()["data"]
    assert order_after["payment_status"] == "PAID"


def test_completed_payment_creates_exactly_one_payment_received_notification(client, register_business, db):
    from sqlalchemy import select

    from app.models.notification import Notification, NotificationType

    headers, payload = register_business(email="owner-notif@paytest.com")
    order = _create_order(client, headers, quantity=2, price="25.00")

    response = client.post(
        "/api/payments",
        json={"order_id": order["id"], "amount": "50.00", "method": "CASH"},
        headers=headers,
    )
    assert response.json()["data"]["status"] == "COMPLETED"

    notifications = db.execute(
        select(Notification).where(
            Notification.type == NotificationType.PAYMENT_RECEIVED,
            Notification.business_id == payload["user"]["business_id"],
        )
    ).scalars().all()
    assert len(notifications) == 1
    assert notifications[0].entity_id == order["id"]


def test_pending_payment_does_not_create_a_notification(client, register_business, db):
    from sqlalchemy import select

    from app.models.notification import Notification, NotificationType

    headers, payload = register_business(email="owner-notif-pending@paytest.com")
    order = _create_order(client, headers, quantity=2, price="25.00")

    response = client.post(
        "/api/payments",
        json={"order_id": order["id"], "amount": "50.00", "method": "CASH", "status": "PENDING"},
        headers=headers,
    )
    assert response.json()["data"]["status"] == "PENDING"

    notifications = db.execute(
        select(Notification).where(
            Notification.type == NotificationType.PAYMENT_RECEIVED,
            Notification.business_id == payload["user"]["business_id"],
        )
    ).scalars().all()
    assert notifications == []


def test_failed_payment_does_not_create_a_notification(client, register_business, db):
    from sqlalchemy import select

    from app.models.notification import Notification, NotificationType

    headers, payload = register_business(email="owner-notif-failed@paytest.com")
    order = _create_order(client, headers, quantity=2, price="25.00")

    response = client.post(
        "/api/payments",
        json={"order_id": order["id"], "amount": "50.00", "method": "CASH", "status": "FAILED"},
        headers=headers,
    )
    assert response.json()["data"]["status"] == "FAILED"

    notifications = db.execute(
        select(Notification).where(
            Notification.type == NotificationType.PAYMENT_RECEIVED,
            Notification.business_id == payload["user"]["business_id"],
        )
    ).scalars().all()
    assert notifications == []


def test_partial_payment_marks_order_partially_paid(client, register_business):
    headers, _ = register_business(email="owner2@paytest.com")
    order = _create_order(client, headers, quantity=2, price="25.00")  # total = 50.00

    client.post("/api/payments", json={"order_id": order["id"], "amount": "20.00", "method": "CARD"}, headers=headers)

    order_after = client.get(f"/api/orders/{order['id']}", headers=headers).json()["data"]
    assert order_after["payment_status"] == "PARTIALLY_PAID"


def test_multiple_payments_accumulate_towards_total(client, register_business):
    headers, _ = register_business(email="owner3@paytest.com")
    order = _create_order(client, headers, quantity=2, price="25.00")  # total = 50.00

    client.post("/api/payments", json={"order_id": order["id"], "amount": "30.00", "method": "CASH"}, headers=headers)
    still_partial = client.get(f"/api/orders/{order['id']}", headers=headers).json()["data"]
    assert still_partial["payment_status"] == "PARTIALLY_PAID"

    client.post("/api/payments", json={"order_id": order["id"], "amount": "20.00", "method": "CASH"}, headers=headers)
    now_paid = client.get(f"/api/orders/{order['id']}", headers=headers).json()["data"]
    assert now_paid["payment_status"] == "PAID"


def test_payment_lists_filtered_by_order(client, register_business):
    headers, _ = register_business(email="owner4@paytest.com")
    order_1 = _create_order(client, headers)
    order_2 = _create_order(client, headers)

    client.post("/api/payments", json={"order_id": order_1["id"], "amount": "10.00", "method": "CASH"}, headers=headers)
    client.post("/api/payments", json={"order_id": order_2["id"], "amount": "10.00", "method": "CASH"}, headers=headers)

    filtered = client.get(f"/api/payments?order_id={order_1['id']}", headers=headers).json()["data"]
    assert len(filtered) == 1
    assert filtered[0]["order_id"] == order_1["id"]


def test_manager_can_record_payments_but_employee_cannot(client, register_business):
    owner_headers, _ = register_business(email="owner5@paytest.com")
    order = _create_order(client, owner_headers)

    manager = client.post(
        "/api/users",
        json={"full_name": "Manager", "email": "manager5@paytest.com", "role": "MANAGER"},
        headers=owner_headers,
    ).json()["data"]
    employee = client.post(
        "/api/users",
        json={"full_name": "Employee", "email": "employee5@paytest.com", "role": "EMPLOYEE"},
        headers=owner_headers,
    ).json()["data"]

    def login(email, password):
        token = client.post("/api/auth/login", json={"email": email, "password": password}).json()["data"][
            "access_token"
        ]
        return {"Authorization": f"Bearer {token}"}

    manager_headers = login("manager5@paytest.com", manager["temporary_password"])
    employee_headers = login("employee5@paytest.com", employee["temporary_password"])

    assert client.post(
        "/api/payments", json={"order_id": order["id"], "amount": "10.00", "method": "CASH"}, headers=manager_headers
    ).status_code == 201
    assert client.post(
        "/api/payments", json={"order_id": order["id"], "amount": "10.00", "method": "CASH"}, headers=employee_headers
    ).status_code == 403


def test_tenant_isolation_for_payments(client, register_business):
    headers_a, _ = register_business(business_name="Pay A", email="ownera@payisolation.com")
    headers_b, _ = register_business(business_name="Pay B", email="ownerb@payisolation.com")
    order_b = _create_order(client, headers_b)

    cross_tenant = client.post(
        "/api/payments", json={"order_id": order_b["id"], "amount": "10.00", "method": "CASH"}, headers=headers_a
    )
    assert cross_tenant.status_code == 404
