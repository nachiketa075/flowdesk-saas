from app.models.audit_log import AuditLog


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


def test_owner_can_get_business_settings(client, register_business):
    headers, payload = register_business(business_name="Acme Retail", email="owner@settings.com")

    response = client.get("/api/settings", headers=headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["id"] == payload["user"]["business_id"]
    assert data["name"] == "Acme Retail"
    assert data["currency"] == "USD"
    assert data["allow_backorder"] is False
    assert data["low_stock_notifications_enabled"] is True
    assert data["default_tax_rate"] == 0.0
    assert data["legal_name"] is None
    assert data["postal_code"] is None
    # Internal fields must never be exposed.
    assert "next_order_seq" not in data
    assert "next_invoice_seq" not in data
    assert "settings" not in data


def test_owner_can_update_supported_settings(client, register_business):
    headers, _ = register_business(email="owner-update@settings.com")

    response = client.patch(
        "/api/settings",
        json={
            "name": "Renamed Business",
            "legal_name": "Renamed Business LLC",
            "email": "billing@renamed.com",
            "phone": "+1 555-0100",
            "address": "123 Main St",
            "city": "Springfield",
            "state": "IL",
            "country": "USA",
            "postal_code": "400097",
            "tax_id": "TAX-123",
            "currency": "eur",
            "allow_backorder": True,
            "low_stock_notifications_enabled": False,
            "default_tax_rate": 7.5,
        },
        headers=headers,
    )
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["name"] == "Renamed Business"
    assert data["legal_name"] == "Renamed Business LLC"
    assert data["email"] == "billing@renamed.com"
    assert data["postal_code"] == "400097"
    assert data["currency"] == "EUR"  # normalized to uppercase
    assert data["allow_backorder"] is True
    assert data["low_stock_notifications_enabled"] is False
    assert data["default_tax_rate"] == 7.5

    # Persisted, not just returned once.
    refetched = client.get("/api/settings", headers=headers).json()["data"]
    assert refetched["name"] == "Renamed Business"
    assert refetched["currency"] == "EUR"


def test_partial_update_only_touches_provided_fields(client, register_business):
    headers, _ = register_business(business_name="Untouched Name", email="partial@settings.com")

    response = client.patch("/api/settings", json={"phone": "+1 555-0199"}, headers=headers)
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["phone"] == "+1 555-0199"
    assert data["name"] == "Untouched Name"


def test_update_validation_failures(client, register_business):
    headers, _ = register_business(email="invalid@settings.com")

    assert client.patch("/api/settings", json={"name": "A"}, headers=headers).status_code == 422
    assert client.patch("/api/settings", json={"email": "not-an-email"}, headers=headers).status_code == 422
    assert client.patch("/api/settings", json={"currency": "US"}, headers=headers).status_code == 422
    assert client.patch("/api/settings", json={"currency": "12A"}, headers=headers).status_code == 422
    assert client.patch("/api/settings", json={"default_tax_rate": -1}, headers=headers).status_code == 422


def test_postal_code_validation(client, register_business):
    headers, _ = register_business(email="pincode-validation@settings.com")

    for invalid in ["00000", "000000", "12345", "1234567", "abcdef", "40009A"]:
        response = client.patch("/api/settings", json={"postal_code": invalid}, headers=headers)
        assert response.status_code == 422, f"expected {invalid!r} to be rejected"

    valid = client.patch("/api/settings", json={"postal_code": "560038"}, headers=headers)
    assert valid.status_code == 200, valid.text
    assert valid.json()["data"]["postal_code"] == "560038"

    # Whitespace is trimmed before validation, and an empty string clears the field.
    trimmed = client.patch("/api/settings", json={"postal_code": " 110001 "}, headers=headers)
    assert trimmed.status_code == 200, trimmed.text
    assert trimmed.json()["data"]["postal_code"] == "110001"

    cleared = client.patch("/api/settings", json={"postal_code": ""}, headers=headers)
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["data"]["postal_code"] is None


def test_settings_require_authentication(client):
    assert client.get("/api/settings").status_code == 401
    assert client.patch("/api/settings", json={"name": "Nope"}).status_code == 401


def test_settings_read_requires_permission(client, register_business):
    owner_headers, _ = register_business(email="owner-perm@settings.com")
    employee = _create_user(client, owner_headers, email="employee-perm@settings.com", role="EMPLOYEE")
    employee_headers = _login(client, employee["email"], employee["temporary_password"])

    assert client.get("/api/settings", headers=owner_headers).status_code == 200
    assert client.get("/api/settings", headers=employee_headers).status_code == 403


def test_settings_update_requires_permission(client, register_business):
    owner_headers, _ = register_business(email="owner-perm2@settings.com")
    admin = _create_user(client, owner_headers, email="admin-perm2@settings.com", role="ADMIN")
    admin_headers = _login(client, admin["email"], admin["temporary_password"])

    # ADMIN has no settings:* grants -- only OWNER does.
    response = client.patch("/api/settings", json={"name": "Blocked"}, headers=admin_headers)
    assert response.status_code == 403
    assert client.patch("/api/settings", json={"name": "Allowed"}, headers=owner_headers).status_code == 200


def test_settings_are_tenant_isolated(client, register_business):
    headers_a, _ = register_business(business_name="Tenant A", email="tenant-a@settings.com")
    headers_b, _ = register_business(business_name="Tenant B", email="tenant-b@settings.com")

    client.patch("/api/settings", json={"name": "Tenant A Renamed"}, headers=headers_a)

    business_a = client.get("/api/settings", headers=headers_a).json()["data"]
    business_b = client.get("/api/settings", headers=headers_b).json()["data"]
    assert business_a["name"] == "Tenant A Renamed"
    assert business_b["name"] == "Tenant B"
    assert business_a["id"] != business_b["id"]


def test_cross_tenant_update_cannot_target_another_business(client, register_business):
    headers_a, payload_a = register_business(business_name="Isolated A", email="iso-a@settings.com")
    headers_b, payload_b = register_business(business_name="Isolated B", email="iso-b@settings.com")

    # There is no business_id path/body param to target -- the endpoint always
    # operates on the caller's own tenant. Even trying to smuggle one in the
    # body must be rejected, not silently ignored, and must never affect B.
    response = client.patch(
        "/api/settings",
        json={"name": "Hijacked", "business_id": payload_b["user"]["business_id"]},
        headers=headers_a,
    )
    assert response.status_code == 422

    business_b = client.get("/api/settings", headers=headers_b).json()["data"]
    assert business_b["name"] == "Isolated B"
    assert payload_a["user"]["business_id"] != payload_b["user"]["business_id"]


def test_protected_internal_fields_are_rejected(client, register_business):
    headers, payload = register_business(email="protected@settings.com")

    for field, value in [
        ("id", "11111111-1111-1111-1111-111111111111"),
        ("business_id", "22222222-2222-2222-2222-222222222222"),
        ("next_order_seq", 999),
        ("next_invoice_seq", 999),
        ("created_at", "2020-01-01T00:00:00Z"),
        ("updated_at", "2020-01-01T00:00:00Z"),
    ]:
        response = client.patch("/api/settings", json={field: value}, headers=headers)
        assert response.status_code == 422, f"expected {field} to be rejected"

    # None of the rejected requests should have changed anything.
    data = client.get("/api/settings", headers=headers).json()["data"]
    assert data["id"] == payload["user"]["business_id"]


def test_audit_log_created_on_successful_update(db, client, register_business):
    headers, payload = register_business(email="audited@settings.com")
    business_id = payload["user"]["business_id"]

    response = client.patch("/api/settings", json={"phone": "+1 555-0111"}, headers=headers)
    assert response.status_code == 200

    log = (
        db.query(AuditLog)
        .filter(AuditLog.business_id == business_id, AuditLog.action == "update_business_settings")
        .order_by(AuditLog.created_at.desc())
        .first()
    )
    assert log is not None
    assert log.entity_type == "business"
    assert log.entity_id == business_id
    assert log.new_value == {"phone": "+1 555-0111"}
    assert log.old_value == {"phone": None}


def test_audit_log_includes_changed_postal_code(db, client, register_business):
    headers, payload = register_business(email="pincode-audit@settings.com")
    business_id = payload["user"]["business_id"]

    response = client.patch("/api/settings", json={"postal_code": "400097"}, headers=headers)
    assert response.status_code == 200

    log = (
        db.query(AuditLog)
        .filter(AuditLog.business_id == business_id, AuditLog.action == "update_business_settings")
        .order_by(AuditLog.created_at.desc())
        .first()
    )
    assert log is not None
    assert log.new_value == {"postal_code": "400097"}
    assert log.old_value == {"postal_code": None}


def test_no_audit_log_when_update_has_no_fields(db, client, register_business):
    headers, payload = register_business(email="empty-patch@settings.com")
    business_id = payload["user"]["business_id"]

    response = client.patch("/api/settings", json={}, headers=headers)
    assert response.status_code == 200

    count = (
        db.query(AuditLog)
        .filter(AuditLog.business_id == business_id, AuditLog.action == "update_business_settings")
        .count()
    )
    assert count == 0
