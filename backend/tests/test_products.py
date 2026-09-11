def _create_category(client, headers, name="Electronics"):
    response = client.post("/api/categories", json={"name": name}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()["data"]


def _create_supplier(client, headers, name="Acme Supply"):
    response = client.post("/api/suppliers", json={"name": name}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()["data"]


def _product_payload(**overrides):
    payload = {
        "sku": "SKU-100",
        "name": "Wireless Mouse",
        "cost_price": "10.50",
        "selling_price": "19.99",
        "current_stock": 50,
        "minimum_stock": 10,
    }
    payload.update(overrides)
    return payload


def test_create_product_with_category_and_supplier(client, register_business):
    headers, _ = register_business(email="owner@producttest.com")
    category = _create_category(client, headers)
    supplier = _create_supplier(client, headers)

    response = client.post(
        "/api/products",
        json=_product_payload(category_id=category["id"], supplier_id=supplier["id"]),
        headers=headers,
    )

    assert response.status_code == 201, response.text
    data = response.json()["data"]
    assert data["category_name"] == "Electronics"
    assert data["supplier_name"] == "Acme Supply"
    assert data["is_low_stock"] is False


def test_sku_must_be_unique_per_business(client, register_business):
    headers, _ = register_business(email="owner2@producttest.com")
    client.post("/api/products", json=_product_payload(), headers=headers)

    response = client.post("/api/products", json=_product_payload(name="Different name"), headers=headers)
    assert response.status_code == 409


def test_same_sku_allowed_across_different_businesses(client, register_business):
    headers_a, _ = register_business(email="ownera@producttest.com")
    headers_b, _ = register_business(email="ownerb@producttest.com")

    assert client.post("/api/products", json=_product_payload(), headers=headers_a).status_code == 201
    assert client.post("/api/products", json=_product_payload(), headers=headers_b).status_code == 201


def test_product_cannot_reference_another_businesss_category(client, register_business):
    headers_a, _ = register_business(email="ownerc@producttest.com")
    headers_b, _ = register_business(email="ownerd@producttest.com")
    foreign_category = _create_category(client, headers_b)

    response = client.post(
        "/api/products",
        json=_product_payload(category_id=foreign_category["id"]),
        headers=headers_a,
    )
    assert response.status_code == 422


def test_low_stock_flag_and_filter(client, register_business):
    headers, _ = register_business(email="owner3@producttest.com")
    client.post(
        "/api/products",
        json=_product_payload(sku="LOW-1", current_stock=2, minimum_stock=10),
        headers=headers,
    )
    client.post(
        "/api/products",
        json=_product_payload(sku="OK-1", current_stock=100, minimum_stock=10),
        headers=headers,
    )

    response = client.get("/api/products?low_stock_only=true", headers=headers)
    assert response.status_code == 200
    skus = [p["sku"] for p in response.json()["data"]]
    assert skus == ["LOW-1"]


def test_product_search_matches_name_and_sku(client, register_business):
    headers, _ = register_business(email="owner4@producttest.com")
    client.post("/api/products", json=_product_payload(sku="ABC-1", name="Blue Widget"), headers=headers)
    client.post("/api/products", json=_product_payload(sku="XYZ-2", name="Red Gadget"), headers=headers)

    by_name = client.get("/api/products?search=widget", headers=headers).json()["data"]
    assert len(by_name) == 1 and by_name[0]["sku"] == "ABC-1"

    by_sku = client.get("/api/products?search=XYZ", headers=headers).json()["data"]
    assert len(by_sku) == 1 and by_sku[0]["sku"] == "XYZ-2"


def test_employee_can_view_but_not_create_products(client, register_business):
    owner_headers, _ = register_business(email="owner5@producttest.com")
    created = client.post(
        "/api/users",
        json={"full_name": "Employee One", "email": "employee5@producttest.com", "role": "EMPLOYEE"},
        headers=owner_headers,
    ).json()["data"]

    login = client.post(
        "/api/auth/login",
        json={"email": "employee5@producttest.com", "password": created["temporary_password"]},
    )
    employee_headers = {"Authorization": f"Bearer {login.json()['data']['access_token']}"}

    client.post("/api/products", json=_product_payload(), headers=owner_headers)
    assert client.get("/api/products", headers=employee_headers).status_code == 200
    assert client.post("/api/products", json=_product_payload(sku="NEW-1"), headers=employee_headers).status_code == 403


def test_delete_category_nulls_out_products_instead_of_failing(client, register_business):
    headers, _ = register_business(email="owner6@producttest.com")
    category = _create_category(client, headers)
    product = client.post(
        "/api/products", json=_product_payload(category_id=category["id"]), headers=headers
    ).json()["data"]

    assert client.delete(f"/api/categories/{category['id']}", headers=headers).status_code == 200

    refreshed = client.get(f"/api/products/{product['id']}", headers=headers).json()["data"]
    assert refreshed["category_id"] is None
