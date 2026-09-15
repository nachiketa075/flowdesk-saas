import uuid

import pytest

from app.core.exceptions import ConflictError
from app.models.audit_log import AuditLog
from app.models.user import User
from app.schemas.user import UserUpdateRequest
from app.services.user_service import UserService


def _create_user(client, headers, email, role):
    response = client.post("/api/users", json={"full_name": "Team User", "email": email, "role": role}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()["data"]


def test_self_role_change_is_rejected_but_self_name_update_works(client, register_business, db):
    headers, payload = register_business(email="self-safety@example.com")
    user_id = payload["user"]["id"]

    renamed = client.put(f"/api/users/{user_id}", json={"full_name": "Renamed Owner"}, headers=headers)
    assert renamed.status_code == 200
    assert renamed.json()["data"]["full_name"] == "Renamed Owner"

    audit_count = db.query(AuditLog).filter(AuditLog.action == "update_user").count()
    rejected = client.put(f"/api/users/{user_id}", json={"role": "EMPLOYEE"}, headers=headers)
    assert rejected.status_code == 409
    assert rejected.json()["error"]["message"] == "You cannot change your own role."
    assert db.query(AuditLog).filter(AuditLog.action == "update_user").count() == audit_count


def test_authorized_owner_can_change_another_users_role(client, register_business):
    headers, _ = register_business(email="other-role@example.com")
    employee = _create_user(client, headers, "other-employee@example.com", "EMPLOYEE")
    response = client.put(f"/api/users/{employee['id']}", json={"role": "ADMIN"}, headers=headers)
    assert response.status_code == 200
    assert response.json()["data"]["role"] == "ADMIN"


def test_last_owner_cannot_be_deactivated_through_update(client, register_business):
    headers, payload = register_business(email="last-update@example.com")
    response = client.put(f"/api/users/{payload['user']['id']}", json={"is_active": False}, headers=headers)
    assert response.status_code == 409
    assert response.json()["error"]["message"] == "At least one active owner is required."


def test_last_owner_cannot_be_demoted_or_deactivated_by_service(client, register_business, db):
    headers, payload = register_business(email="last-service@example.com")
    admin_data = _create_user(client, headers, "last-service-admin@example.com", "ADMIN")
    owner = db.get(User, uuid.UUID(payload["user"]["id"]))
    admin = db.get(User, uuid.UUID(admin_data["id"]))
    service = UserService(db, owner.business_id)

    with pytest.raises(ConflictError, match="At least one active owner is required"):
        service.update_user(owner.id, UserUpdateRequest(role="ADMIN"), admin)
    with pytest.raises(ConflictError, match="At least one active owner is required"):
        service.delete_user(owner.id, admin)
    assert owner.is_active is True
    assert owner.role.name == "OWNER"


def test_one_owner_can_be_demoted_or_deactivated_when_another_is_active(client, register_business):
    headers, _ = register_business(email="two-owners@example.com")
    second = _create_user(client, headers, "second-owner@example.com", "OWNER")
    demoted = client.put(f"/api/users/{second['id']}", json={"role": "ADMIN"}, headers=headers)
    assert demoted.status_code == 200

    third = _create_user(client, headers, "third-owner@example.com", "OWNER")
    assert client.delete(f"/api/users/{third['id']}", headers=headers).status_code == 200


def test_inactive_and_cross_tenant_owners_do_not_count(client, register_business, db):
    headers_a, payload_a = register_business(email="owner-count-a@example.com")
    inactive = _create_user(client, headers_a, "inactive-owner@example.com", "OWNER")
    inactive_model = db.get(User, uuid.UUID(inactive["id"]))
    inactive_model.is_active = False
    db.flush()
    register_business(email="owner-count-b@example.com")

    response = client.put(f"/api/users/{payload_a['user']['id']}", json={"is_active": False}, headers=headers_a)
    assert response.status_code == 409
    assert response.json()["error"]["message"] == "At least one active owner is required."


def test_users_update_permission_is_unchanged(client, register_business):
    headers, payload = register_business(email="safety-permission-owner@example.com")
    employee = _create_user(client, headers, "safety-permission-employee@example.com", "EMPLOYEE")
    login = client.post("/api/auth/login", json={"email": employee["email"], "password": employee["temporary_password"]}).json()["data"]
    employee_headers = {"Authorization": f"Bearer {login['access_token']}"}
    response = client.put(f"/api/users/{payload['user']['id']}", json={"full_name": "Blocked"}, headers=employee_headers)
    assert response.status_code == 403
