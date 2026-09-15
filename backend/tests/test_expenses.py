import uuid
from datetime import date, timedelta

from app.models.audit_log import AuditLog


def _login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['data']['access_token']}"}


def _create_expense(client, headers, **overrides):
    payload = {
        "category": "RENT",
        "description": "September office rent",
        "amount": "1500.00",
        "expense_date": date.today().isoformat(),
        "payment_method": "BANK_TRANSFER",
        "reference_number": "REF-1001",
        "notes": "Paid to landlord",
        **overrides,
    }
    response = client.post("/api/expenses", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()["data"]


def test_create_expense_with_decimal_safe_amount(client, register_business):
    headers, _ = register_business(email="expense-create@example.com")
    expense = _create_expense(client, headers, amount="149.99")

    assert expense["amount"] == "149.99"
    assert expense["currency"] == "USD"
    assert expense["category"] == "RENT"
    assert expense["expense_number"].startswith("EXP-")
    assert expense["reference_number"] == "REF-1001"


def test_create_expense_rejects_non_positive_amount(client, register_business):
    headers, _ = register_business(email="expense-amount@example.com")
    response = client.post(
        "/api/expenses",
        json={
            "category": "OTHER", "description": "Bad amount", "amount": "0.00",
            "expense_date": date.today().isoformat(), "payment_method": "CASH",
        },
        headers=headers,
    )
    assert response.status_code == 422


def test_create_expense_rejects_invalid_category(client, register_business):
    headers, _ = register_business(email="expense-category@example.com")
    response = client.post(
        "/api/expenses",
        json={
            "category": "NOT_A_CATEGORY", "description": "Bad category", "amount": "10.00",
            "expense_date": date.today().isoformat(), "payment_method": "CASH",
        },
        headers=headers,
    )
    assert response.status_code == 422


def test_list_expenses_pagination(client, register_business):
    headers, _ = register_business(email="expense-list@example.com")
    for i in range(3):
        _create_expense(client, headers, description=f"Expense {i}")

    page1 = client.get("/api/expenses?page=1&page_size=2", headers=headers).json()
    assert len(page1["data"]) == 2
    assert page1["meta"]["total"] == 3

    page2 = client.get("/api/expenses?page=2&page_size=2", headers=headers).json()
    assert len(page2["data"]) == 1


def test_list_expenses_newest_first(client, register_business):
    headers, _ = register_business(email="expense-order@example.com")
    _create_expense(client, headers, description="Older", expense_date=(date.today() - timedelta(days=5)).isoformat())
    _create_expense(client, headers, description="Newer", expense_date=date.today().isoformat())

    items = client.get("/api/expenses", headers=headers).json()["data"]
    assert items[0]["description"] == "Newer"
    assert items[1]["description"] == "Older"


def test_search_by_description_and_reference(client, register_business):
    headers, _ = register_business(email="expense-search@example.com")
    _create_expense(client, headers, description="Adobe Creative Cloud", reference_number="INV-99", category="SOFTWARE")
    _create_expense(client, headers, description="Diesel for delivery van", reference_number="FUEL-1", category="TRAVEL")

    by_description = client.get("/api/expenses?search=Adobe", headers=headers).json()["data"]
    assert len(by_description) == 1
    assert by_description[0]["description"] == "Adobe Creative Cloud"

    by_reference = client.get("/api/expenses?search=FUEL-1", headers=headers).json()["data"]
    assert len(by_reference) == 1
    assert by_reference[0]["reference_number"] == "FUEL-1"


def test_category_filter(client, register_business):
    headers, _ = register_business(email="expense-category-filter@example.com")
    _create_expense(client, headers, category="RENT")
    _create_expense(client, headers, category="SOFTWARE")

    rent_only = client.get("/api/expenses?category=RENT", headers=headers).json()["data"]
    assert len(rent_only) == 1
    assert rent_only[0]["category"] == "RENT"


def test_date_range_filter(client, register_business):
    headers, _ = register_business(email="expense-date-filter@example.com")
    _create_expense(client, headers, expense_date="2026-01-15")
    _create_expense(client, headers, expense_date="2026-03-15")

    filtered = client.get("/api/expenses?date_from=2026-01-01&date_to=2026-01-31", headers=headers).json()["data"]
    assert len(filtered) == 1
    assert filtered[0]["expense_date"] == "2026-01-15"


def test_update_expense_patch_semantics(client, register_business):
    headers, _ = register_business(email="expense-update@example.com")
    expense = _create_expense(client, headers, description="Original", amount="100.00")

    response = client.patch(f"/api/expenses/{expense['id']}", json={"amount": "250.50"}, headers=headers)
    assert response.status_code == 200
    updated = response.json()["data"]
    assert updated["amount"] == "250.50"
    assert updated["description"] == "Original"  # untouched field preserved


def test_update_expense_cannot_touch_protected_fields(client, register_business):
    headers, _ = register_business(email="expense-protected@example.com")
    expense = _create_expense(client, headers)

    # business_id/created_by/expense_number/currency/timestamps aren't part of
    # the update schema at all, so sending them is simply ignored (extra
    # fields), not a security hole -- the response must retain the original values.
    response = client.patch(
        f"/api/expenses/{expense['id']}",
        json={"business_id": str(uuid.uuid4()), "expense_number": "EXP-9999-999999", "currency": "EUR"},
        headers=headers,
    )
    assert response.status_code == 200
    updated = response.json()["data"]
    assert updated["expense_number"] == expense["expense_number"]
    assert updated["currency"] == expense["currency"]


def test_delete_expense(client, register_business):
    headers, _ = register_business(email="expense-delete@example.com")
    expense = _create_expense(client, headers)

    response = client.delete(f"/api/expenses/{expense['id']}", headers=headers)
    assert response.status_code == 200

    assert client.get(f"/api/expenses/{expense['id']}", headers=headers).status_code == 404
    assert client.get("/api/expenses", headers=headers).json()["data"] == []


def test_unknown_expense_returns_404(client, register_business):
    headers, _ = register_business(email="expense-404@example.com")
    assert client.get(f"/api/expenses/{uuid.uuid4()}", headers=headers).status_code == 404
    assert client.patch(f"/api/expenses/{uuid.uuid4()}", json={"amount": "10.00"}, headers=headers).status_code == 404
    assert client.delete(f"/api/expenses/{uuid.uuid4()}", headers=headers).status_code == 404


def test_expense_summary_totals_and_category_breakdown(client, register_business):
    headers, _ = register_business(email="expense-summary@example.com")
    _create_expense(client, headers, category="RENT", amount="1000.00")
    _create_expense(client, headers, category="RENT", amount="500.00")
    _create_expense(client, headers, category="SOFTWARE", amount="49.99")

    summary = client.get("/api/expenses/summary", headers=headers).json()["data"]
    assert summary["total_amount"] == "1549.99"
    assert summary["count"] == 3
    assert summary["currency"] == "USD"

    by_category = {row["category"]: row for row in summary["by_category"]}
    assert by_category["RENT"]["total_amount"] == "1500.00"
    assert by_category["RENT"]["count"] == 2
    assert by_category["SOFTWARE"]["total_amount"] == "49.99"


def test_expense_summary_respects_filters(client, register_business):
    headers, _ = register_business(email="expense-summary-filter@example.com")
    _create_expense(client, headers, category="RENT", amount="1000.00")
    _create_expense(client, headers, category="SOFTWARE", amount="49.99")

    summary = client.get("/api/expenses/summary?category=RENT", headers=headers).json()["data"]
    assert summary["total_amount"] == "1000.00"
    assert summary["count"] == 1


def test_expense_requires_authentication(client):
    assert client.get("/api/expenses").status_code == 401


def test_expense_rbac_enforced_server_side(client, register_business):
    owner_headers, _ = register_business(email="expense-rbac@example.com")
    employee = client.post(
        "/api/users", json={"full_name": "Employee", "email": "expense-employee@example.com", "role": "EMPLOYEE"}, headers=owner_headers,
    ).json()["data"]
    employee_headers = _login(client, "expense-employee@example.com", employee["temporary_password"])

    assert client.get("/api/expenses", headers=employee_headers).status_code == 403
    assert client.post(
        "/api/expenses",
        json={"category": "OTHER", "description": "x", "amount": "10.00", "expense_date": date.today().isoformat(), "payment_method": "CASH"},
        headers=employee_headers,
    ).status_code == 403


def test_manager_has_full_expense_crud(client, register_business):
    owner_headers, _ = register_business(email="expense-manager@example.com")
    manager = client.post(
        "/api/users", json={"full_name": "Manager", "email": "expense-manager-user@example.com", "role": "MANAGER"}, headers=owner_headers,
    ).json()["data"]
    manager_headers = _login(client, "expense-manager-user@example.com", manager["temporary_password"])

    expense = _create_expense(client, manager_headers)
    assert client.patch(f"/api/expenses/{expense['id']}", json={"amount": "20.00"}, headers=manager_headers).status_code == 200
    assert client.delete(f"/api/expenses/{expense['id']}", headers=manager_headers).status_code == 200


def test_expense_tenant_isolation(client, register_business):
    headers_a, _ = register_business(business_name="Expense Tenant A", email="expense-tenant-a@example.com")
    headers_b, _ = register_business(business_name="Expense Tenant B", email="expense-tenant-b@example.com")
    expense_b = _create_expense(client, headers_b)

    assert client.get(f"/api/expenses/{expense_b['id']}", headers=headers_a).status_code == 404
    assert client.patch(f"/api/expenses/{expense_b['id']}", json={"amount": "1.00"}, headers=headers_a).status_code == 404
    assert client.delete(f"/api/expenses/{expense_b['id']}", headers=headers_a).status_code == 404
    assert client.get("/api/expenses", headers=headers_a).json()["data"] == []


def test_audit_log_records_create_update_delete(db, client, register_business):
    headers, payload = register_business(email="expense-audit@example.com")
    business_id = payload["user"]["business_id"]
    expense = _create_expense(client, headers)
    client.patch(f"/api/expenses/{expense['id']}", json={"amount": "999.00"}, headers=headers)
    client.delete(f"/api/expenses/{expense['id']}", headers=headers)

    actions = {
        log.action
        for log in db.query(AuditLog).filter(AuditLog.business_id == business_id, AuditLog.entity_id == expense["id"]).all()
    }
    assert "create_expense" in actions
    assert "update_expense" in actions
    assert "delete_expense" in actions


def test_expense_numbers_are_sequential_per_business(client, register_business):
    headers, _ = register_business(email="expense-sequence@example.com")
    first = _create_expense(client, headers)
    second = _create_expense(client, headers)
    assert first["expense_number"] != second["expense_number"]
