from datetime import datetime, timezone

from app.models.notification import NotificationType
from app.services.notification_service import NotificationService


def _create(db, business_id, *, title="Notice", message="Something happened", user_id=None, created_at=None):
    notification = NotificationService(db).create(
        business_id=business_id,
        type=NotificationType.SYSTEM,
        title=title,
        message=message,
        user_id=user_id,
    )
    if created_at is not None:
        notification.created_at = created_at
        db.flush()
    return notification


def test_create_notification_through_service_sets_defaults(db, client, register_business):
    _, payload = register_business(email="notif-create@example.com")
    business_id = payload["user"]["business_id"]

    notification = _create(db, business_id, title="Low stock", message="Gold Ring is below minimum stock")

    assert notification.id is not None
    assert notification.business_id == business_id
    assert notification.user_id is None
    assert notification.type == NotificationType.SYSTEM
    assert notification.is_read is False
    assert notification.read_at is None


def test_list_notifications_orders_newest_first_and_paginates(db, client, register_business):
    headers, payload = register_business(email="notif-list@example.com")
    business_id = payload["user"]["business_id"]

    for i in range(3):
        _create(
            db,
            business_id,
            title=f"Notice {i}",
            created_at=datetime(2026, 1, i + 1, tzinfo=timezone.utc),
        )

    first_page = client.get("/api/notifications?page=1&page_size=2", headers=headers).json()
    assert [n["title"] for n in first_page["data"]] == ["Notice 2", "Notice 1"]
    assert first_page["meta"] == {"page": 1, "page_size": 2, "total": 3, "total_pages": 2}

    second_page = client.get("/api/notifications?page=2&page_size=2", headers=headers).json()
    assert [n["title"] for n in second_page["data"]] == ["Notice 0"]


def test_list_notifications_unread_only_filter(db, client, register_business):
    headers, payload = register_business(email="notif-unread-filter@example.com")
    business_id = payload["user"]["business_id"]

    read_one = _create(db, business_id, title="Read me")
    _create(db, business_id, title="Still unread")
    read_one.is_read = True
    db.flush()

    unread = client.get("/api/notifications?unread_only=true", headers=headers).json()["data"]
    assert [n["title"] for n in unread] == ["Still unread"]


def test_unread_count(db, client, register_business):
    headers, payload = register_business(email="notif-count@example.com")
    business_id = payload["user"]["business_id"]

    assert client.get("/api/notifications/unread-count", headers=headers).json()["data"]["unread_count"] == 0

    _create(db, business_id)
    _create(db, business_id)

    assert client.get("/api/notifications/unread-count", headers=headers).json()["data"]["unread_count"] == 2


def test_mark_one_read(db, client, register_business):
    headers, payload = register_business(email="notif-mark-one@example.com")
    business_id = payload["user"]["business_id"]
    notification = _create(db, business_id)

    response = client.post(f"/api/notifications/{notification.id}/read", headers=headers)
    assert response.status_code == 200
    body = response.json()["data"]
    assert body["is_read"] is True
    assert body["read_at"] is not None
    assert client.get("/api/notifications/unread-count", headers=headers).json()["data"]["unread_count"] == 0


def test_mark_all_read(db, client, register_business):
    headers, payload = register_business(email="notif-mark-all@example.com")
    business_id = payload["user"]["business_id"]
    _create(db, business_id)
    _create(db, business_id)
    _create(db, business_id)

    response = client.post("/api/notifications/read-all", headers=headers)
    assert response.status_code == 200
    assert response.json()["data"]["updated"] == 3
    assert client.get("/api/notifications/unread-count", headers=headers).json()["data"]["unread_count"] == 0

    # Calling it again has nothing left to update.
    again = client.post("/api/notifications/read-all", headers=headers)
    assert again.json()["data"]["updated"] == 0


def test_mark_read_on_unknown_notification_is_not_found(client, register_business):
    headers, _ = register_business(email="notif-unknown@example.com")
    response = client.post("/api/notifications/00000000-0000-0000-0000-000000000000/read", headers=headers)
    assert response.status_code == 404


def test_user_targeted_notifications_are_only_visible_to_that_user(db, client, register_business):
    owner_headers, owner_payload = register_business(email="notif-target-owner@example.com")
    owner_id = owner_payload["user"]["id"]
    business_id = owner_payload["user"]["business_id"]

    employee = client.post(
        "/api/users",
        json={"full_name": "Employee", "email": "notif-target-employee@example.com", "role": "EMPLOYEE"},
        headers=owner_headers,
    ).json()["data"]
    login = client.post(
        "/api/auth/login",
        json={"email": "notif-target-employee@example.com", "password": employee["temporary_password"]},
    )
    employee_headers = {"Authorization": f"Bearer {login.json()['data']['access_token']}"}

    _create(db, business_id, title="Business-wide")
    _create(db, business_id, title="For owner", user_id=owner_id)
    _create(db, business_id, title="For employee", user_id=employee["id"])

    owner_titles = {n["title"] for n in client.get("/api/notifications", headers=owner_headers).json()["data"]}
    employee_titles = {n["title"] for n in client.get("/api/notifications", headers=employee_headers).json()["data"]}

    assert owner_titles == {"Business-wide", "For owner"}
    assert employee_titles == {"Business-wide", "For employee"}


def test_notifications_are_tenant_isolated(db, client, register_business):
    headers_a, payload_a = register_business(business_name="Notif A", email="notif-tenant-a@example.com")
    headers_b, payload_b = register_business(business_name="Notif B", email="notif-tenant-b@example.com")

    notification_a = _create(db, payload_a["user"]["business_id"], title="Belongs to A")
    _create(db, payload_b["user"]["business_id"], title="Belongs to B")

    titles_b = {n["title"] for n in client.get("/api/notifications", headers=headers_b).json()["data"]}
    assert "Belongs to A" not in titles_b

    # Business B cannot mark business A's notification as read, nor inflate its own unread count from it.
    hijack = client.post(f"/api/notifications/{notification_a.id}/read", headers=headers_b)
    assert hijack.status_code == 404


def test_notifications_require_authentication(client):
    assert client.get("/api/notifications").status_code == 401
    assert client.get("/api/notifications/unread-count").status_code == 401
    assert client.post("/api/notifications/00000000-0000-0000-0000-000000000000/read").status_code == 401
    assert client.post("/api/notifications/read-all").status_code == 401


def test_every_existing_role_can_read_its_own_notifications(client, register_business):
    """`notifications:read` is granted to every role in the current permission
    catalog (it's low-risk and every user needs to see their own notices), so
    there is no role fixture that should be blocked -- this instead pins down
    that the permission dependency is wired correctly for the lowest-privilege
    role rather than accidentally open to unauthenticated callers."""
    owner_headers, _ = register_business(email="notif-rbac-owner@example.com")
    employee = client.post(
        "/api/users",
        json={"full_name": "Employee", "email": "notif-rbac-employee@example.com", "role": "EMPLOYEE"},
        headers=owner_headers,
    ).json()["data"]
    login = client.post(
        "/api/auth/login",
        json={"email": "notif-rbac-employee@example.com", "password": employee["temporary_password"]},
    )
    employee_headers = {"Authorization": f"Bearer {login.json()['data']['access_token']}"}

    assert client.get("/api/notifications", headers=employee_headers).status_code == 200
