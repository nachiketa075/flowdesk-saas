from datetime import datetime, timedelta, timezone

from app.models.audit_log import AuditLog
from app.services.audit_service import AuditService


def _create_log(
    db,
    business_id,
    *,
    user_id=None,
    user_email=None,
    action="create_product",
    entity_type="product",
    entity_id="entity-1",
    created_at=None,
):
    AuditService(db).log(
        business_id=business_id,
        user_id=user_id,
        user_email=user_email,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        old_value={"name": "Before"},
        new_value={"name": "After"},
        ip_address="192.0.2.1",
    )
    log = (
        db.query(AuditLog)
        .filter(AuditLog.business_id == business_id, AuditLog.entity_id == entity_id)
        .order_by(AuditLog.created_at.desc())
        .first()
    )
    if created_at is not None:
        log.created_at = created_at
        db.flush()
    return log


def _create_user(client, headers, *, email, role):
    response = client.post(
        "/api/users",
        json={"full_name": f"{role.title()} User", "email": email, "role": role},
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]


def _login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['data']['access_token']}"}


def test_owner_can_list_audit_logs_newest_first_with_safe_fields(db, client, register_business):
    headers, payload = register_business(email="audit-list@example.com")
    business_id = payload["user"]["business_id"]
    actor_id = payload["user"]["id"]
    base = datetime(2026, 1, 1, tzinfo=timezone.utc)
    _create_log(db, business_id, user_id=actor_id, user_email="audit-list@example.com", entity_id="old", created_at=base)
    _create_log(db, business_id, user_id=actor_id, user_email="audit-list@example.com", action="update_product", entity_id="new", created_at=base + timedelta(days=1))

    response = client.get("/api/audit-logs?entity_type=product", headers=headers)
    assert response.status_code == 200
    items = response.json()["data"]
    assert [item["entity_id"] for item in items] == ["new", "old"]
    assert items[0]["user_email"] == "audit-list@example.com"
    assert items[0]["old_value"] == {"name": "Before"}
    assert items[0]["new_value"] == {"name": "After"}
    assert "business_id" not in items[0]
    assert "ip_address" not in items[0]


def test_audit_logs_paginate(db, client, register_business):
    headers, payload = register_business(email="audit-pages@example.com")
    business_id = payload["user"]["business_id"]
    base = datetime(2026, 2, 1, tzinfo=timezone.utc)
    for index in range(3):
        _create_log(db, business_id, entity_id=f"page-{index}", created_at=base + timedelta(days=index))

    first = client.get("/api/audit-logs?entity_type=product&page=1&page_size=2", headers=headers).json()
    second = client.get("/api/audit-logs?entity_type=product&page=2&page_size=2", headers=headers).json()
    assert [item["entity_id"] for item in first["data"]] == ["page-2", "page-1"]
    assert first["meta"] == {"page": 1, "page_size": 2, "total": 3, "total_pages": 2}
    assert [item["entity_id"] for item in second["data"]] == ["page-0"]


def test_audit_logs_are_tenant_isolated(db, client, register_business):
    headers_a, payload_a = register_business(business_name="Audit A", email="audit-a@example.com")
    headers_b, payload_b = register_business(business_name="Audit B", email="audit-b@example.com")
    _create_log(db, payload_a["user"]["business_id"], entity_id="tenant-a")
    _create_log(db, payload_b["user"]["business_id"], entity_id="tenant-b")

    ids_a = {item["entity_id"] for item in client.get("/api/audit-logs", headers=headers_a).json()["data"]}
    ids_b = {item["entity_id"] for item in client.get("/api/audit-logs", headers=headers_b).json()["data"]}
    assert "tenant-b" not in ids_a
    assert "tenant-a" not in ids_b


def test_audit_logs_require_permission_and_authentication(client, register_business):
    owner_headers, _ = register_business(email="audit-rbac-owner@example.com")
    employee = _create_user(client, owner_headers, email="audit-rbac-employee@example.com", role="EMPLOYEE")
    employee_headers = _login(client, employee["email"], employee["temporary_password"])

    assert client.get("/api/audit-logs", headers=employee_headers).status_code == 403
    assert client.get("/api/audit-logs").status_code == 401


def test_admin_can_list_audit_logs(client, register_business):
    owner_headers, _ = register_business(email="audit-admin-owner@example.com")
    admin = _create_user(client, owner_headers, email="audit-admin@example.com", role="ADMIN")
    admin_headers = _login(client, admin["email"], admin["temporary_password"])
    assert client.get("/api/audit-logs", headers=admin_headers).status_code == 200


def test_audit_log_filters(db, client, register_business):
    headers, payload = register_business(email="audit-filters@example.com")
    business_id = payload["user"]["business_id"]
    actor_id = payload["user"]["id"]
    base = datetime(2026, 3, 10, 12, tzinfo=timezone.utc)
    _create_log(db, business_id, user_id=actor_id, action="create_product", entity_type="product", entity_id="match", created_at=base)
    _create_log(db, business_id, action="create_order", entity_type="order", entity_id="other", created_at=base + timedelta(days=5))

    cases = [
        "action=create_product",
        "entity_type=product",
        f"user_id={actor_id}&entity_type=product",
        "date_from=2026-03-10T00:00:00%2B00:00&date_to=2026-03-10T23:59:59%2B00:00",
    ]
    for query in cases:
        items = client.get(f"/api/audit-logs?{query}", headers=headers).json()["data"]
        assert [item["entity_id"] for item in items] == ["match"]


def test_audit_log_date_range_is_inclusive_and_validated(db, client, register_business):
    headers, payload = register_business(email="audit-dates@example.com")
    boundary = datetime(2026, 4, 1, 8, 30, tzinfo=timezone.utc)
    _create_log(db, payload["user"]["business_id"], entity_id="boundary", created_at=boundary)

    exact = client.get(
        "/api/audit-logs?date_from=2026-04-01T08:30:00%2B00:00&date_to=2026-04-01T08:30:00%2B00:00",
        headers=headers,
    )
    assert [item["entity_id"] for item in exact.json()["data"]] == ["boundary"]
    assert client.get(
        "/api/audit-logs?date_from=2026-04-02T00:00:00%2B00:00&date_to=2026-04-01T00:00:00%2B00:00",
        headers=headers,
    ).status_code == 422
    assert client.get("/api/audit-logs?date_from=2026-04-01T00:00:00", headers=headers).status_code == 422
