import uuid

from app.models.audit_log import AuditLog


class _FakeMailService:
    """Records .send() calls instead of touching a real network/SMTP connection."""

    def __init__(self, raise_error: Exception | None = None):
        self.calls: list[dict] = []
        self.raise_error = raise_error

    def send(self, to, subject, body, *, attachment_filename=None, attachment_content=None, attachment_content_type="application/octet-stream"):
        if self.raise_error is not None:
            raise self.raise_error
        self.calls.append(
            {
                "to": to,
                "subject": subject,
                "body": body,
                "attachment_filename": attachment_filename,
                "attachment_content": attachment_content,
                "attachment_content_type": attachment_content_type,
            }
        )


def _install_fake_mail(monkeypatch, *, raise_error: Exception | None = None) -> _FakeMailService:
    fake = _FakeMailService(raise_error=raise_error)
    monkeypatch.setattr("app.services.invoice_service.get_mail_service", lambda: fake)
    return fake


def _login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['data']['access_token']}"}


def _create_order(client, headers, *, customer_email="billing@example.com", price="100.00"):
    marker = uuid.uuid4().hex[:8]
    customer = client.post(
        "/api/customers",
        json={"name": "Invoice Customer", "email": customer_email, "company": "Acme Co"},
        headers=headers,
    ).json()["data"]
    product = client.post(
        "/api/products",
        json={
            "sku": f"MAIL-{marker}", "name": "Consulting package",
            "cost_price": "20.00", "selling_price": price, "current_stock": 50, "minimum_stock": 1,
        },
        headers=headers,
    ).json()["data"]
    response = client.post(
        "/api/orders",
        json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 1, "unit_price": price}]},
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()["data"], customer, product


def _create_issued_invoice(client, headers, *, customer_email="billing@example.com"):
    order, customer, product = _create_order(client, headers, customer_email=customer_email)
    invoice = client.post("/api/invoices", json={"order_id": order["id"]}, headers=headers).json()["data"]
    issued = client.post(f"/api/invoices/{invoice['id']}/issue", headers=headers)
    assert issued.status_code == 200, issued.text
    return issued.json()["data"], customer


def test_send_invoice_email_success_with_correct_recipient_and_attachment(client, register_business, monkeypatch):
    headers, _ = register_business(email="mail-send@example.com")
    fake = _install_fake_mail(monkeypatch)
    invoice, customer = _create_issued_invoice(client, headers, customer_email="billing@acme.test")

    response = client.post(f"/api/invoices/{invoice['id']}/send-email", headers=headers)
    assert response.status_code == 200, response.text

    assert len(fake.calls) == 1
    call = fake.calls[0]
    assert call["to"] == "billing@acme.test"
    assert call["attachment_filename"] == f"invoice-{invoice['invoice_number']}.pdf"
    assert call["attachment_content"].startswith(b"%PDF")
    assert call["attachment_content_type"] == "application/pdf"


def test_send_invoice_email_subject_and_body_contain_real_fields(client, register_business, monkeypatch):
    headers, payload = register_business(business_name="Acme Traders", email="mail-content@example.com")
    fake = _install_fake_mail(monkeypatch)
    invoice, customer = _create_issued_invoice(client, headers)

    response = client.post(f"/api/invoices/{invoice['id']}/send-email", headers=headers)
    assert response.status_code == 200, response.text

    call = fake.calls[0]
    assert invoice["invoice_number"] in call["subject"]
    assert "Acme Traders" in call["subject"]
    assert customer["name"] in call["body"]
    assert invoice["invoice_number"] in call["body"]
    assert invoice["due_date"] in call["body"]
    assert f"{invoice['currency']} {float(invoice['total']):.2f}" in call["body"]


def test_send_invoice_email_missing_customer_email_returns_clear_error(client, register_business, monkeypatch):
    headers, _ = register_business(email="mail-no-email@example.com")
    fake = _install_fake_mail(monkeypatch)
    invoice, customer = _create_issued_invoice(client, headers, customer_email=None)

    response = client.post(f"/api/invoices/{invoice['id']}/send-email", headers=headers)
    assert response.status_code == 400
    assert "email" in response.json()["error"]["message"].lower()
    assert fake.calls == []


def test_send_invoice_email_blocked_for_draft_invoice(client, register_business, monkeypatch):
    headers, _ = register_business(email="mail-draft@example.com")
    fake = _install_fake_mail(monkeypatch)
    order, customer, product = _create_order(client, headers)
    invoice = client.post("/api/invoices", json={"order_id": order["id"]}, headers=headers).json()["data"]

    response = client.post(f"/api/invoices/{invoice['id']}/send-email", headers=headers)
    assert response.status_code == 409
    assert fake.calls == []


def test_send_invoice_email_blocked_for_cancelled_invoice(client, register_business, monkeypatch):
    headers, _ = register_business(email="mail-cancelled@example.com")
    fake = _install_fake_mail(monkeypatch)
    order, customer, product = _create_order(client, headers)
    invoice = client.post("/api/invoices", json={"order_id": order["id"]}, headers=headers).json()["data"]
    cancelled = client.post(f"/api/invoices/{invoice['id']}/cancel", headers=headers)
    assert cancelled.status_code == 200, cancelled.text

    response = client.post(f"/api/invoices/{invoice['id']}/send-email", headers=headers)
    assert response.status_code == 409
    assert fake.calls == []


def test_send_invoice_email_rbac_enforced_server_side(client, register_business, monkeypatch):
    owner_headers, _ = register_business(email="mail-rbac@example.com")
    fake = _install_fake_mail(monkeypatch)
    invoice, customer = _create_issued_invoice(client, owner_headers)

    employee = client.post(
        "/api/users", json={"full_name": "Employee", "email": "mail-employee@example.com", "role": "EMPLOYEE"}, headers=owner_headers,
    ).json()["data"]
    employee_headers = _login(client, "mail-employee@example.com", employee["temporary_password"])

    response = client.post(f"/api/invoices/{invoice['id']}/send-email", headers=employee_headers)
    assert response.status_code == 403
    assert fake.calls == []


def test_send_invoice_email_manager_lacks_permission(client, register_business, monkeypatch):
    """MANAGER only has invoices:read today (not issue/cancel/update), and
    Send Invoice deliberately reuses invoices:issue rather than adding a new
    permission -- so MANAGER should be excluded here too, consistent with
    that existing role boundary."""
    owner_headers, _ = register_business(email="mail-manager@example.com")
    fake = _install_fake_mail(monkeypatch)
    invoice, customer = _create_issued_invoice(client, owner_headers)

    manager = client.post(
        "/api/users", json={"full_name": "Manager", "email": "mail-manager-user@example.com", "role": "MANAGER"}, headers=owner_headers,
    ).json()["data"]
    manager_headers = _login(client, "mail-manager-user@example.com", manager["temporary_password"])

    response = client.post(f"/api/invoices/{invoice['id']}/send-email", headers=manager_headers)
    assert response.status_code == 403
    assert fake.calls == []


def test_send_invoice_email_tenant_isolation(client, register_business, monkeypatch):
    headers_a, _ = register_business(business_name="Mail Tenant A", email="mail-tenant-a@example.com")
    headers_b, _ = register_business(business_name="Mail Tenant B", email="mail-tenant-b@example.com")
    fake = _install_fake_mail(monkeypatch)
    invoice_b, _ = _create_issued_invoice(client, headers_b)

    response = client.post(f"/api/invoices/{invoice_b['id']}/send-email", headers=headers_a)
    assert response.status_code == 404
    assert fake.calls == []


def test_send_invoice_email_provider_failure_does_not_create_success_audit(client, register_business, monkeypatch, db):
    headers, payload = register_business(email="mail-failure@example.com")
    business_id = payload["user"]["business_id"]
    fake = _install_fake_mail(monkeypatch, raise_error=RuntimeError("SMTP connection refused"))
    invoice, customer = _create_issued_invoice(client, headers)

    response = client.post(f"/api/invoices/{invoice['id']}/send-email", headers=headers)
    assert response.status_code == 502
    # Provider details are never leaked to the client.
    assert "SMTP" not in response.text
    assert "smtp" not in response.text.lower()

    actions = {
        log.action
        for log in db.query(AuditLog).filter(AuditLog.business_id == business_id, AuditLog.entity_id == invoice["id"]).all()
    }
    assert "send_invoice_email" not in actions


def test_send_invoice_email_success_creates_audit_log(client, register_business, monkeypatch, db):
    headers, payload = register_business(email="mail-audit@example.com")
    business_id = payload["user"]["business_id"]
    _install_fake_mail(monkeypatch)
    invoice, customer = _create_issued_invoice(client, headers, customer_email="audit-recipient@example.com")

    response = client.post(f"/api/invoices/{invoice['id']}/send-email", headers=headers)
    assert response.status_code == 200, response.text

    log = (
        db.query(AuditLog)
        .filter(AuditLog.business_id == business_id, AuditLog.entity_id == invoice["id"], AuditLog.action == "send_invoice_email")
        .one_or_none()
    )
    assert log is not None
    assert log.new_value["recipient"] == "audit-recipient@example.com"
    # No secrets or raw attachment bytes ever make it into the audit trail.
    assert "smtp" not in str(log.new_value).lower()
    assert "password" not in str(log.new_value).lower()


def test_invoice_data_unchanged_after_successful_send(client, register_business, monkeypatch):
    headers, _ = register_business(email="mail-unchanged@example.com")
    _install_fake_mail(monkeypatch)
    invoice, customer = _create_issued_invoice(client, headers)

    before = client.get(f"/api/invoices/{invoice['id']}", headers=headers).json()["data"]
    response = client.post(f"/api/invoices/{invoice['id']}/send-email", headers=headers)
    assert response.status_code == 200, response.text
    after = client.get(f"/api/invoices/{invoice['id']}", headers=headers).json()["data"]

    assert after["status"] == before["status"]
    assert after["total"] == before["total"]
    assert after["amount_paid"] == before["amount_paid"]
    assert after["balance_due"] == before["balance_due"]
    assert after["updated_at"] == before["updated_at"]


def test_send_invoice_email_requires_authentication(client):
    assert client.post(f"/api/invoices/{uuid.uuid4()}/send-email").status_code == 401


def test_send_unknown_invoice_returns_404(client, register_business, monkeypatch):
    headers, _ = register_business(email="mail-404@example.com")
    fake = _install_fake_mail(monkeypatch)
    response = client.post(f"/api/invoices/{uuid.uuid4()}/send-email", headers=headers)
    assert response.status_code == 404
    assert fake.calls == []


def test_retry_after_failure_succeeds_once_provider_recovers(client, register_business, monkeypatch, db):
    headers, payload = register_business(email="mail-retry@example.com")
    business_id = payload["user"]["business_id"]
    invoice, customer = _create_issued_invoice(client, headers)

    _install_fake_mail(monkeypatch, raise_error=RuntimeError("temporary outage"))
    failed = client.post(f"/api/invoices/{invoice['id']}/send-email", headers=headers)
    assert failed.status_code == 502

    fake = _install_fake_mail(monkeypatch)
    retried = client.post(f"/api/invoices/{invoice['id']}/send-email", headers=headers)
    assert retried.status_code == 200, retried.text
    assert len(fake.calls) == 1

    actions = [
        log.action
        for log in db.query(AuditLog).filter(AuditLog.business_id == business_id, AuditLog.entity_id == invoice["id"]).all()
        if log.action == "send_invoice_email"
    ]
    assert len(actions) == 1
