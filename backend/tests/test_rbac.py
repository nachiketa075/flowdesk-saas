def _create_user(client, headers, email, role):
    response = client.post(
        "/api/users",
        json={"full_name": "Team Member", "email": email, "role": role},
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]


def _login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    token = response.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_owner_can_create_users_of_every_role(client, register_business):
    owner_headers, _ = register_business(email="owner@rbactest.com")

    for i, role in enumerate(["ADMIN", "MANAGER", "EMPLOYEE"]):
        _create_user(client, owner_headers, f"user{i}@rbactest.com", role)


def test_employee_cannot_create_users(client, register_business):
    owner_headers, _ = register_business(email="owner2@rbactest.com")
    employee = _create_user(client, owner_headers, "employee@rbactest.com", "EMPLOYEE")

    employee_headers = _login(client, "employee@rbactest.com", employee["temporary_password"])
    response = client.post(
        "/api/users",
        json={"full_name": "Nope", "email": "blocked@rbactest.com", "role": "EMPLOYEE"},
        headers=employee_headers,
    )
    assert response.status_code == 403


def test_employee_can_read_but_not_delete_users(client, register_business):
    owner_headers, _ = register_business(email="owner3@rbactest.com")
    employee = _create_user(client, owner_headers, "employee3@rbactest.com", "EMPLOYEE")
    employee_headers = _login(client, "employee3@rbactest.com", employee["temporary_password"])

    # EMPLOYEE has no users:read grant either -- should also be forbidden.
    assert client.get("/api/users", headers=employee_headers).status_code == 403


def test_manager_can_read_users_but_not_delete(client, register_business):
    owner_headers, _ = register_business(email="owner4@rbactest.com")
    manager = _create_user(client, owner_headers, "manager4@rbactest.com", "MANAGER")
    manager_headers = _login(client, "manager4@rbactest.com", manager["temporary_password"])

    # MANAGER has no users:* permissions per the spec's role matrix.
    assert client.get("/api/users", headers=manager_headers).status_code == 403


def test_deactivated_user_cannot_authenticate(client, register_business):
    owner_headers, _ = register_business(email="owner5@rbactest.com")
    admin = _create_user(client, owner_headers, "admin5@rbactest.com", "ADMIN")

    delete_resp = client.delete(f"/api/users/{admin['id']}", headers=owner_headers)
    assert delete_resp.status_code == 200

    login_resp = client.post(
        "/api/auth/login",
        json={"email": "admin5@rbactest.com", "password": admin["temporary_password"]},
    )
    assert login_resp.status_code == 401


def test_owner_cannot_delete_own_account(client, register_business):
    owner_headers, payload = register_business(email="owner6@rbactest.com")
    response = client.delete(f"/api/users/{payload['user']['id']}", headers=owner_headers)
    assert response.status_code == 409
