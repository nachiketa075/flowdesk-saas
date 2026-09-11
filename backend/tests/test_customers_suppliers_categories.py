def test_customer_crud(client, register_business):
    headers, _ = register_business(email="owner@ccstest.com")

    created = client.post(
        "/api/customers", json={"name": "Jane Buyer", "email": "jane@buyer.com"}, headers=headers
    )
    assert created.status_code == 201
    customer_id = created.json()["data"]["id"]

    fetched = client.get(f"/api/customers/{customer_id}", headers=headers)
    assert fetched.status_code == 200
    assert fetched.json()["data"]["name"] == "Jane Buyer"

    updated = client.put(
        f"/api/customers/{customer_id}", json={"company": "Buyer Corp"}, headers=headers
    )
    assert updated.status_code == 200
    assert updated.json()["data"]["company"] == "Buyer Corp"
    assert updated.json()["data"]["name"] == "Jane Buyer"  # untouched fields survive a partial update

    assert client.delete(f"/api/customers/{customer_id}", headers=headers).status_code == 200
    assert client.get(f"/api/customers/{customer_id}", headers=headers).status_code == 404


def test_customer_search_and_sort(client, register_business):
    headers, _ = register_business(email="owner2@ccstest.com")
    client.post("/api/customers", json={"name": "Alice Adams", "company": "Adams LLC"}, headers=headers)
    client.post("/api/customers", json={"name": "Bob Brown", "company": "Brown Co"}, headers=headers)

    search_result = client.get("/api/customers?search=Adams", headers=headers).json()["data"]
    assert len(search_result) == 1
    assert search_result[0]["name"] == "Alice Adams"

    sorted_asc = client.get("/api/customers?sort_by=name&sort_dir=asc", headers=headers).json()["data"]
    assert [c["name"] for c in sorted_asc] == ["Alice Adams", "Bob Brown"]


def test_supplier_crud(client, register_business):
    headers, _ = register_business(email="owner@supptest.com")

    created = client.post(
        "/api/suppliers", json={"name": "Global Parts", "tax_id": "TX-9"}, headers=headers
    )
    assert created.status_code == 201
    supplier_id = created.json()["data"]["id"]

    updated = client.put(f"/api/suppliers/{supplier_id}", json={"phone": "555-0100"}, headers=headers)
    assert updated.status_code == 200
    assert updated.json()["data"]["phone"] == "555-0100"

    assert client.delete(f"/api/suppliers/{supplier_id}", headers=headers).status_code == 200
    assert client.get(f"/api/suppliers/{supplier_id}", headers=headers).status_code == 404


def test_category_name_unique_per_business(client, register_business):
    headers, _ = register_business(email="owner@cattest.com")
    assert client.post("/api/categories", json={"name": "Tools"}, headers=headers).status_code == 201

    dup = client.post("/api/categories", json={"name": "Tools"}, headers=headers)
    assert dup.status_code == 409


def test_category_name_can_repeat_across_businesses(client, register_business):
    headers_a, _ = register_business(email="ownera@cattest.com")
    headers_b, _ = register_business(email="ownerb@cattest.com")

    assert client.post("/api/categories", json={"name": "Tools"}, headers=headers_a).status_code == 201
    assert client.post("/api/categories", json={"name": "Tools"}, headers=headers_b).status_code == 201


def test_manager_can_read_and_write_customers_but_employee_is_read_only(client, register_business):
    owner_headers, _ = register_business(email="owner@permtest.com")

    manager = client.post(
        "/api/users",
        json={"full_name": "Manager One", "email": "manager@permtest.com", "role": "MANAGER"},
        headers=owner_headers,
    ).json()["data"]
    employee = client.post(
        "/api/users",
        json={"full_name": "Employee One", "email": "employee@permtest.com", "role": "EMPLOYEE"},
        headers=owner_headers,
    ).json()["data"]

    def login_headers(email, password):
        token = client.post("/api/auth/login", json={"email": email, "password": password}).json()["data"][
            "access_token"
        ]
        return {"Authorization": f"Bearer {token}"}

    manager_headers = login_headers("manager@permtest.com", manager["temporary_password"])
    employee_headers = login_headers("employee@permtest.com", employee["temporary_password"])

    assert client.post(
        "/api/customers", json={"name": "Manager's Customer"}, headers=manager_headers
    ).status_code == 201

    assert client.get("/api/customers", headers=employee_headers).status_code == 200
    assert client.post(
        "/api/customers", json={"name": "Blocked"}, headers=employee_headers
    ).status_code == 403


def test_tenant_isolation_across_catalog_resources(client, register_business):
    headers_a, _ = register_business(business_name="Catalog A", email="ownera@isolation2.com")
    headers_b, _ = register_business(business_name="Catalog B", email="ownerb@isolation2.com")

    customer_b = client.post(
        "/api/customers", json={"name": "B's Customer"}, headers=headers_b
    ).json()["data"]

    assert client.get(f"/api/customers/{customer_b['id']}", headers=headers_a).status_code == 404
    assert client.put(
        f"/api/customers/{customer_b['id']}", json={"name": "Hijacked"}, headers=headers_a
    ).status_code == 404
    assert client.delete(f"/api/customers/{customer_b['id']}", headers=headers_a).status_code == 404

    listed_a = client.get("/api/customers", headers=headers_a).json()["data"]
    assert all(c["id"] != customer_b["id"] for c in listed_a)
