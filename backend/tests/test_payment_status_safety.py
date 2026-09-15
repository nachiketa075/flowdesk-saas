import uuid

import pytest

from app.models.audit_log import AuditLog


def _create_order(client, headers):
    marker = uuid.uuid4().hex[:8]
    customer = client.post("/api/customers", json={"name": "Status Customer"}, headers=headers).json()["data"]
    product = client.post("/api/products", json={
        "sku": f"STS-{marker}", "name": "Status Product", "cost_price": "10.00",
        "selling_price": "50.00", "current_stock": 10, "minimum_stock": 1,
    }, headers=headers).json()["data"]
    return client.post("/api/orders", json={
        "customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 1}],
    }, headers=headers).json()["data"]


def _create_payment(client, headers, status):
    order = _create_order(client, headers)
    response = client.post("/api/payments", json={
        "order_id": order["id"], "amount": "50.00", "method": "CASH", "status": status,
        "reference_number": "ORIGINAL",
    }, headers=headers)
    assert response.status_code == 201, response.text
    return order, response.json()["data"]


@pytest.mark.parametrize("old_status,new_status", [
    ("PENDING", "COMPLETED"), ("PENDING", "FAILED"),
    ("FAILED", "PENDING"), ("FAILED", "COMPLETED"),
    ("COMPLETED", "REFUNDED"),
])
def test_valid_payment_status_transitions(client, register_business, old_status, new_status):
    headers, _ = register_business(email=f"valid-{old_status}-{new_status}@example.com")
    _, payment = _create_payment(client, headers, old_status)
    response = client.put(f"/api/payments/{payment['id']}", json={"status": new_status}, headers=headers)
    assert response.status_code == 200
    assert response.json()["data"]["status"] == new_status


@pytest.mark.parametrize("old_status,new_status", [
    ("PENDING", "REFUNDED"), ("FAILED", "REFUNDED"),
    ("COMPLETED", "PENDING"), ("COMPLETED", "FAILED"),
    ("REFUNDED", "PENDING"), ("REFUNDED", "COMPLETED"), ("REFUNDED", "FAILED"),
])
def test_invalid_payment_status_transitions(client, register_business, db, old_status, new_status):
    headers, _ = register_business(email=f"invalid-{old_status}-{new_status}@example.com")
    _, payment = _create_payment(client, headers, old_status)
    audits_before = db.query(AuditLog).filter(AuditLog.action == "update_payment").count()
    response = client.put(f"/api/payments/{payment['id']}", json={"status": new_status}, headers=headers)
    assert response.status_code == 400
    assert response.json()["error"]["message"] == f"Payment status cannot change from {old_status} to {new_status}."
    assert client.get(f"/api/payments/{payment['id']}", headers=headers).json()["data"]["status"] == old_status
    assert db.query(AuditLog).filter(AuditLog.action == "update_payment").count() == audits_before


@pytest.mark.parametrize("status", ["PENDING", "COMPLETED", "FAILED", "REFUNDED"])
def test_same_status_and_reference_only_updates_remain_valid(client, register_business, status):
    headers, _ = register_business(email=f"same-{status}@example.com")
    _, payment = _create_payment(client, headers, status)
    same = client.put(f"/api/payments/{payment['id']}", json={"status": status}, headers=headers)
    assert same.status_code == 200
    reference = client.put(f"/api/payments/{payment['id']}", json={"reference_number": "CORRECTED"}, headers=headers)
    assert reference.status_code == 200
    assert reference.json()["data"]["status"] == status
    assert reference.json()["data"]["reference_number"] == "CORRECTED"


def test_valid_and_invalid_transitions_preserve_reconciliation_boundaries(client, register_business, db):
    headers, _ = register_business(email="payment-reconcile-safety@example.com")
    order, payment = _create_payment(client, headers, "PENDING")
    invoice = client.post("/api/invoices", json={"order_id": order["id"]}, headers=headers).json()["data"]
    invoice = client.post(f"/api/invoices/{invoice['id']}/issue", headers=headers).json()["data"]
    assert invoice["balance_due"] == "50.00"

    completed = client.put(f"/api/payments/{payment['id']}", json={"status": "COMPLETED"}, headers=headers)
    assert completed.status_code == 200
    assert client.get(f"/api/orders/{order['id']}", headers=headers).json()["data"]["payment_status"] == "PAID"
    paid_invoice = client.get(f"/api/invoices/{invoice['id']}", headers=headers).json()["data"]
    assert paid_invoice["status"] == "PAID"
    assert paid_invoice["balance_due"] == "0.00"

    audits_before = db.query(AuditLog).filter(AuditLog.action == "update_payment").count()
    rejected = client.put(f"/api/payments/{payment['id']}", json={"status": "FAILED"}, headers=headers)
    assert rejected.status_code == 400
    assert client.get(f"/api/orders/{order['id']}", headers=headers).json()["data"]["payment_status"] == "PAID"
    unchanged_invoice = client.get(f"/api/invoices/{invoice['id']}", headers=headers).json()["data"]
    assert unchanged_invoice["status"] == "PAID"
    assert unchanged_invoice["balance_due"] == "0.00"
    assert db.query(AuditLog).filter(AuditLog.action == "update_payment").count() == audits_before


def test_update_payment_tenant_and_permission_behavior_is_unchanged(client, register_business):
    headers_a, _ = register_business(email="payment-update-a@example.com")
    headers_b, _ = register_business(email="payment-update-b@example.com")
    _, payment_b = _create_payment(client, headers_b, "PENDING")
    assert client.put(f"/api/payments/{payment_b['id']}", json={"status": "FAILED"}, headers=headers_a).status_code == 404

    manager = client.post("/api/users", json={"full_name": "Manager", "email": "payment-update-manager@example.com", "role": "MANAGER"}, headers=headers_a).json()["data"]
    token = client.post("/api/auth/login", json={"email": manager["email"], "password": manager["temporary_password"]}).json()["data"]["access_token"]
    assert client.put(f"/api/payments/{payment_b['id']}", json={"reference_number": "BLOCKED"}, headers={"Authorization": f"Bearer {token}"}).status_code == 403
