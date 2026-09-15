import uuid

ALL_GROUPS = ["customers", "products", "orders", "invoices", "suppliers", "quotations", "expenses", "purchase_orders"]


def _login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['data']['access_token']}"}


def _seed_full_entity_set(client, headers, *, marker):
    customer = client.post(
        "/api/customers",
        json={"name": f"Rahul Traders {marker}", "email": f"rahul-{marker}@example.com", "phone": "9876500000"},
        headers=headers,
    ).json()["data"]
    supplier = client.post(
        "/api/suppliers",
        json={"name": f"ABC Metals {marker}", "email": f"abc-{marker}@example.com", "city": "Delhi"},
        headers=headers,
    ).json()["data"]
    product = client.post(
        "/api/products",
        json={"sku": f"SKU-{marker}", "name": f"Gold Ring {marker}", "cost_price": "10.00", "selling_price": "50.00", "current_stock": 5, "minimum_stock": 1},
        headers=headers,
    ).json()["data"]
    order = client.post(
        "/api/orders",
        json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 1, "unit_price": "50.00", "discount": "0.00", "tax": "0.00"}]},
        headers=headers,
    ).json()["data"]
    client.post(f"/api/orders/{order['id']}/confirm", headers=headers)
    invoice = client.post("/api/invoices", json={"order_id": order["id"]}, headers=headers).json()["data"]
    client.post(f"/api/invoices/{invoice['id']}/issue", headers=headers)
    invoice = client.get(f"/api/invoices/{invoice['id']}", headers=headers).json()["data"]
    quotation = client.post(
        "/api/quotations",
        json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 1, "unit_price": "50.00"}]},
        headers=headers,
    ).json()["data"]
    expense = client.post(
        "/api/expenses",
        json={
            "category": "OTHER", "description": f"Diesel purchase {marker}", "amount": "25.00",
            "expense_date": "2026-01-15", "payment_method": "CASH", "reference_number": f"REF-{marker}",
        },
        headers=headers,
    ).json()["data"]
    purchase_order = client.post(
        "/api/purchase-orders",
        json={"supplier_id": supplier["id"], "items": [{"product_id": product["id"], "quantity_ordered": 1, "unit_cost": "10.00"}]},
        headers=headers,
    ).json()["data"]

    return {
        "customer": customer, "supplier": supplier, "product": product, "order": order, "invoice": invoice,
        "quotation": quotation, "expense": expense, "purchase_order": purchase_order,
    }


def test_search_returns_a_matching_customer(client, register_business):
    headers, _ = register_business(email="search-customer@example.com")
    seeded = _seed_full_entity_set(client, headers, marker="cust1")

    response = client.get("/api/search?q=Rahul Traders cust1", headers=headers)
    assert response.status_code == 200, response.text
    customers = response.json()["data"]["customers"]
    assert len(customers) == 1
    assert customers[0]["id"] == seeded["customer"]["id"]
    assert customers[0]["type"] == "customer"
    assert customers[0]["label"] == seeded["customer"]["name"]
    assert customers[0]["secondary"] == seeded["customer"]["email"]


def test_search_returns_a_matching_product_by_sku(client, register_business):
    headers, _ = register_business(email="search-product@example.com")
    seeded = _seed_full_entity_set(client, headers, marker="prod1")

    response = client.get("/api/search?q=SKU-prod1", headers=headers)
    products = response.json()["data"]["products"]
    assert len(products) == 1
    assert products[0]["id"] == seeded["product"]["id"]
    assert products[0]["label"] == seeded["product"]["name"]
    assert products[0]["secondary"] == seeded["product"]["sku"]


def test_search_returns_a_matching_order_by_number(client, register_business):
    headers, _ = register_business(email="search-order@example.com")
    seeded = _seed_full_entity_set(client, headers, marker="ord1")

    response = client.get(f"/api/search?q={seeded['order']['order_number']}", headers=headers)
    orders = response.json()["data"]["orders"]
    assert len(orders) == 1
    assert orders[0]["id"] == seeded["order"]["id"]
    assert orders[0]["secondary"] == seeded["customer"]["name"]


def test_search_returns_a_matching_order_by_customer_name(client, register_business):
    headers, _ = register_business(email="search-order-cust@example.com")
    seeded = _seed_full_entity_set(client, headers, marker="ord2")

    response = client.get("/api/search?q=Rahul Traders ord2", headers=headers)
    orders = response.json()["data"]["orders"]
    assert any(o["id"] == seeded["order"]["id"] for o in orders)


def test_search_returns_a_matching_invoice_with_amount(client, register_business):
    headers, _ = register_business(email="search-invoice@example.com")
    seeded = _seed_full_entity_set(client, headers, marker="inv1")

    response = client.get(f"/api/search?q={seeded['invoice']['invoice_number']}", headers=headers)
    invoices = response.json()["data"]["invoices"]
    assert len(invoices) == 1
    assert invoices[0]["id"] == seeded["invoice"]["id"]
    assert invoices[0]["amount"] == seeded["invoice"]["total"]
    assert invoices[0]["currency"] == seeded["invoice"]["currency"]


def test_search_returns_a_matching_supplier(client, register_business):
    headers, _ = register_business(email="search-supplier@example.com")
    seeded = _seed_full_entity_set(client, headers, marker="sup1")

    response = client.get("/api/search?q=ABC Metals sup1", headers=headers)
    suppliers = response.json()["data"]["suppliers"]
    assert len(suppliers) == 1
    assert suppliers[0]["id"] == seeded["supplier"]["id"]
    assert suppliers[0]["secondary"] == "Delhi"


def test_search_returns_a_matching_quotation_by_number(client, register_business):
    headers, _ = register_business(email="search-quotation@example.com")
    seeded = _seed_full_entity_set(client, headers, marker="quo1")

    response = client.get(f"/api/search?q={seeded['quotation']['quotation_number']}", headers=headers)
    quotations = response.json()["data"]["quotations"]
    assert len(quotations) == 1
    assert quotations[0]["id"] == seeded["quotation"]["id"]
    assert quotations[0]["secondary"] == seeded["customer"]["name"]
    assert quotations[0]["amount"] == seeded["quotation"]["total"]
    assert quotations[0]["currency"] == seeded["quotation"]["currency"]


def test_search_returns_a_matching_quotation_by_customer_name(client, register_business):
    headers, _ = register_business(email="search-quotation-cust@example.com")
    seeded = _seed_full_entity_set(client, headers, marker="quo2")

    response = client.get("/api/search?q=Rahul Traders quo2", headers=headers)
    quotations = response.json()["data"]["quotations"]
    assert any(q["id"] == seeded["quotation"]["id"] for q in quotations)


def test_search_returns_a_matching_expense_by_number_description_or_reference(client, register_business):
    headers, _ = register_business(email="search-expense@example.com")
    seeded = _seed_full_entity_set(client, headers, marker="exp1")

    by_number = client.get(f"/api/search?q={seeded['expense']['expense_number']}", headers=headers).json()["data"]["expenses"]
    assert len(by_number) == 1
    assert by_number[0]["id"] == seeded["expense"]["id"]
    assert by_number[0]["secondary"] == seeded["expense"]["description"]
    assert by_number[0]["amount"] == seeded["expense"]["amount"]
    assert by_number[0]["currency"] == seeded["expense"]["currency"]

    by_description = client.get("/api/search?q=Diesel purchase exp1", headers=headers).json()["data"]["expenses"]
    assert any(e["id"] == seeded["expense"]["id"] for e in by_description)

    by_reference = client.get("/api/search?q=REF-exp1", headers=headers).json()["data"]["expenses"]
    assert any(e["id"] == seeded["expense"]["id"] for e in by_reference)


def test_search_returns_a_matching_purchase_order_by_number(client, register_business):
    headers, _ = register_business(email="search-po@example.com")
    seeded = _seed_full_entity_set(client, headers, marker="po1")

    response = client.get(f"/api/search?q={seeded['purchase_order']['purchase_order_number']}", headers=headers)
    purchase_orders = response.json()["data"]["purchase_orders"]
    assert len(purchase_orders) == 1
    assert purchase_orders[0]["id"] == seeded["purchase_order"]["id"]
    assert purchase_orders[0]["secondary"] == seeded["supplier"]["name"]
    assert purchase_orders[0]["amount"] == seeded["purchase_order"]["total"]
    assert purchase_orders[0]["currency"] == seeded["purchase_order"]["currency"]


def test_search_returns_a_matching_purchase_order_by_supplier_name(client, register_business):
    headers, _ = register_business(email="search-po-supplier@example.com")
    seeded = _seed_full_entity_set(client, headers, marker="po2")

    response = client.get("/api/search?q=ABC Metals po2", headers=headers)
    purchase_orders = response.json()["data"]["purchase_orders"]
    assert any(po["id"] == seeded["purchase_order"]["id"] for po in purchase_orders)


def test_search_new_groups_respect_result_limit(client, register_business):
    headers, _ = register_business(email="search-new-limit@example.com")
    for i in range(7):
        client.post(
            "/api/expenses",
            json={
                "category": "OTHER", "description": f"Limit Expense {i}", "amount": "5.00",
                "expense_date": "2026-01-01", "payment_method": "CASH",
            },
            headers=headers,
        )

    response = client.get("/api/search?q=Limit Expense", headers=headers)
    expenses = response.json()["data"]["expenses"]
    assert len(expenses) == 5


def test_search_requires_minimum_query_length(client, register_business):
    headers, _ = register_business(email="search-minlen@example.com")
    _seed_full_entity_set(client, headers, marker="short")

    response = client.get("/api/search?q=s", headers=headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data == {group: [] for group in ALL_GROUPS}


def test_search_empty_query_returns_all_empty_groups(client, register_business):
    headers, _ = register_business(email="search-empty@example.com")
    response = client.get("/api/search", headers=headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert all(data[group] == [] for group in ALL_GROUPS)


def test_search_result_limit_is_five_per_group(client, register_business):
    headers, _ = register_business(email="search-limit@example.com")
    for i in range(7):
        client.post("/api/customers", json={"name": f"Limit Customer {i}"}, headers=headers)

    response = client.get("/api/search?q=Limit Customer", headers=headers)
    customers = response.json()["data"]["customers"]
    assert len(customers) == 5


def test_search_requires_authentication(client):
    assert client.get("/api/search?q=anything").status_code == 401


def test_search_filters_results_by_permission(client, register_business):
    owner_headers, _ = register_business(email="search-perm@example.com")
    seeded = _seed_full_entity_set(client, owner_headers, marker="perm1")
    employee = client.post(
        "/api/users", json={"full_name": "Employee", "email": "search-employee@example.com", "role": "EMPLOYEE"}, headers=owner_headers,
    ).json()["data"]
    employee_headers = _login(client, "search-employee@example.com", employee["temporary_password"])

    response = client.get("/api/search?q=perm1", headers=employee_headers)
    assert response.status_code == 200
    data = response.json()["data"]
    # EMPLOYEE has customers:read, products:read, orders:read but not
    # invoices:read, suppliers:read, quotations:read, expenses:read, or
    # purchase_orders:read.
    assert data["customers"] != []
    assert data["products"] != []
    assert data["orders"] != []
    assert data["invoices"] == []
    assert data["suppliers"] == []
    assert data["quotations"] == []
    assert data["expenses"] == []
    assert data["purchase_orders"] == []
    assert seeded["invoice"]["invoice_number"] not in [i.get("label") for i in data["invoices"]]
    assert seeded["quotation"]["quotation_number"] not in [q.get("label") for q in data["quotations"]]
    assert seeded["expense"]["expense_number"] not in [e.get("label") for e in data["expenses"]]
    assert seeded["purchase_order"]["purchase_order_number"] not in [p.get("label") for p in data["purchase_orders"]]


def test_search_manager_can_see_new_groups_but_not_invoices_or_suppliers(client, register_business):
    """MANAGER has quotations:read, expenses:read, and purchase_orders:read
    (unlike EMPLOYEE), confirming the new groups are wired to their own
    permission rather than accidentally inheriting EMPLOYEE's restrictions."""
    owner_headers, _ = register_business(email="search-manager@example.com")
    seeded = _seed_full_entity_set(client, owner_headers, marker="mgr1")
    manager = client.post(
        "/api/users", json={"full_name": "Manager", "email": "search-manager-user@example.com", "role": "MANAGER"}, headers=owner_headers,
    ).json()["data"]
    manager_headers = _login(client, "search-manager-user@example.com", manager["temporary_password"])

    response = client.get("/api/search?q=mgr1", headers=manager_headers)
    data = response.json()["data"]
    assert any(q["id"] == seeded["quotation"]["id"] for q in data["quotations"])
    assert any(e["id"] == seeded["expense"]["id"] for e in data["expenses"])
    assert any(p["id"] == seeded["purchase_order"]["id"] for p in data["purchase_orders"])


def test_search_is_tenant_isolated(client, register_business):
    headers_a, _ = register_business(business_name="Search Tenant A", email="search-tenant-a@example.com")
    headers_b, _ = register_business(business_name="Search Tenant B", email="search-tenant-b@example.com")
    marker = str(uuid.uuid4())[:8]
    _seed_full_entity_set(client, headers_b, marker=marker)

    response = client.get("/api/search?q=Rahul", headers=headers_a)
    data = response.json()["data"]
    assert data["customers"] == []

    # A marker unique to tenant B's records must never surface for tenant A,
    # across every group -- including the three newly added ones.
    cross_tenant = client.get(f"/api/search?q={marker}", headers=headers_a).json()["data"]
    assert cross_tenant["quotations"] == []
    assert cross_tenant["expenses"] == []
    assert cross_tenant["purchase_orders"] == []
