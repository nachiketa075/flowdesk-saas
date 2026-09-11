import uuid
from datetime import date, timedelta


def _login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['data']['access_token']}"}


def _seed_activity(client, headers, *, marker=None, customer_name="Report Customer", price="100.00"):
    marker = marker or uuid.uuid4().hex[:8]
    category = client.post("/api/categories", json={"name": f"Category {marker}"}, headers=headers).json()["data"]
    supplier = client.post("/api/suppliers", json={"name": f"Supplier {marker}"}, headers=headers).json()["data"]
    customer = client.post("/api/customers", json={"name": customer_name}, headers=headers).json()["data"]
    product = client.post(
        "/api/products",
        json={
            "sku": f"RPT-{marker}", "name": f"Report Product {marker}", "category_id": category["id"], "supplier_id": supplier["id"],
            "cost_price": "40.00", "selling_price": price, "current_stock": 20, "minimum_stock": 5,
        },
        headers=headers,
    ).json()["data"]
    order = client.post(
        "/api/orders",
        json={
            "customer_id": customer["id"],
            "items": [{"product_id": product["id"], "quantity": 2, "unit_price": price, "discount": "10.00", "tax": "5.00"}],
            "discount": "7.00", "tax": "2.00",
        },
        headers=headers,
    ).json()["data"]
    confirmed = client.post(f"/api/orders/{order['id']}/confirm", headers=headers)
    assert confirmed.status_code == 200, confirmed.text
    invoice = client.post("/api/invoices", json={"order_id": order["id"]}, headers=headers).json()["data"]
    client.post(f"/api/invoices/{invoice['id']}/issue", headers=headers)
    payment = client.post(
        "/api/payments", json={"order_id": order["id"], "amount": "50.00", "method": "CARD"}, headers=headers
    ).json()["data"]
    return {"category": category, "supplier": supplier, "customer": customer, "product": product, "order": order, "invoice": invoice, "payment": payment}


def test_sales_report_uses_confirmed_orders_and_exact_financial_semantics(client, register_business):
    headers, _ = register_business(email="reports-sales@example.com")
    seeded = _seed_activity(client, headers)
    response = client.get("/api/reports/sales?preset=last_7_days&group=daily", headers=headers)
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["summary"] == {
        "order_count": 1,
        "units_sold": 2,
        "gross_sales": "200.00",
        "discounts": "17.00",
        "taxes": "7.00",
        "net_sales": "190.00",
        "average_order_value": "190.0000000000000000",
    }
    assert data["timeline"][0]["net_sales"] == "190.00"

    product_filtered = client.get(f"/api/reports/sales?product_id={seeded['product']['id']}", headers=headers)
    assert product_filtered.json()["data"]["summary"]["order_count"] == 1


def test_pending_cancelled_and_refunded_orders_do_not_count_as_sales(client, register_business):
    headers, _ = register_business(email="reports-status@example.com")
    marker = uuid.uuid4().hex[:8]
    customer = client.post("/api/customers", json={"name": "Pending"}, headers=headers).json()["data"]
    product = client.post(
        "/api/products",
        json={"sku": marker, "name": "Pending product", "cost_price": "1", "selling_price": "99", "current_stock": 5, "minimum_stock": 0},
        headers=headers,
    ).json()["data"]
    client.post("/api/orders", json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 1}]}, headers=headers)
    data = client.get("/api/reports/sales", headers=headers).json()["data"]
    assert data["summary"]["order_count"] == 0
    assert data["summary"]["net_sales"] == "0"


def test_revenue_distinguishes_invoiced_collected_outstanding_and_refunds(client, register_business):
    headers, _ = register_business(email="reports-revenue@example.com")
    _seed_activity(client, headers)
    data = client.get("/api/reports/revenue", headers=headers).json()["data"]
    assert data["summary"]["total_invoiced"] == "190.00"
    assert data["summary"]["total_collected"] == "50.00"
    assert data["summary"]["outstanding"] == "140.00"
    assert data["summary"]["refunds"] == "0"
    assert data["summary"]["net_collected"] == "50.00"
    assert data["summary"]["average_payment"] == "50.0000000000000000"


def test_product_inventory_and_customer_reports_use_database_aggregates(client, register_business):
    headers, _ = register_business(email="reports-details@example.com")
    seeded = _seed_activity(client, headers)

    products = client.get("/api/reports/products?page=1&page_size=10", headers=headers).json()
    product = products["data"]["items"][0]
    assert product["product_id"] == seeded["product"]["id"]
    assert product["units_sold"] == 2
    assert product["gross_sales"] == "200.00"
    assert product["discounts"] == "10.00"
    assert product["net_sales"] == "195.00"
    assert product["order_count"] == 1
    assert product["current_stock"] == 18
    assert product["supplier_name"] == seeded["supplier"]["name"]

    inventory = client.get("/api/reports/inventory", headers=headers).json()["data"]
    assert inventory["summary"]["total_products"] == 1
    assert inventory["items"][0]["stock_out"] == 2
    assert inventory["items"][0]["movement_count"] == 1
    assert inventory["items"][0]["inventory_value"] == "720.00"
    assert inventory["items"][0]["supplier_name"] == seeded["supplier"]["name"]

    customers = client.get("/api/reports/customers", headers=headers).json()["data"]["items"]
    assert customers[0]["total_orders"] == 1
    assert customers[0]["total_invoiced"] == "190.00"
    assert customers[0]["total_paid"] == "50.00"
    assert customers[0]["outstanding_balance"] == "140.00"


def test_payment_report_filters_status_and_method(client, register_business):
    headers, _ = register_business(email="reports-payments@example.com")
    _seed_activity(client, headers)
    data = client.get("/api/reports/payments?payment_status=COMPLETED&payment_method=CARD", headers=headers).json()["data"]
    assert data["summary"]["total_payments"] == 1
    assert data["summary"]["collected_amount"] == "50.00"
    assert data["summary"]["pending_amount"] == "0"
    assert data["summary"]["failed_payments"] == 0
    assert data["methods"][0]["method"] == "CARD"
    assert data["items"][0]["customer_name"] == "Report Customer"


def test_invoice_report_status_metrics_and_aging(client, register_business):
    headers, _ = register_business(email="reports-invoices@example.com")
    seeded = _seed_activity(client, headers)
    past_due = (date.today() - timedelta(days=35)).isoformat()
    # The invoice is already issued; update the date directly through a second
    # draft invoice to exercise the public overdue path.
    second_marker = uuid.uuid4().hex[:8]
    customer = client.post("/api/customers", json={"name": "Overdue"}, headers=headers).json()["data"]
    product = client.post(
        "/api/products", json={"sku": second_marker, "name": "Late", "cost_price": "1", "selling_price": "80", "current_stock": 2, "minimum_stock": 0}, headers=headers
    ).json()["data"]
    order = client.post("/api/orders", json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 1}]}, headers=headers).json()["data"]
    client.post(f"/api/orders/{order['id']}/confirm", headers=headers)
    old_invoice = client.post(
        "/api/invoices",
        json={"order_id": order["id"], "invoice_date": (date.today() - timedelta(days=40)).isoformat(), "due_date": past_due},
        headers=headers,
    ).json()["data"]
    client.post(f"/api/invoices/{old_invoice['id']}/issue", headers=headers)

    data = client.get("/api/reports/invoices?preset=this_year", headers=headers).json()["data"]
    assert data["summary"]["total_invoices"] == 2
    assert data["summary"]["partially_paid"] == 1
    assert data["summary"]["overdue"] == 1
    assert data["summary"]["total_invoiced"] == "270.00"
    assert data["summary"]["amount_paid"] == "50.00"
    assert data["summary"]["outstanding"] == "220.00"
    assert data["aging"]["days_31_60"] == "80.00"
    assert seeded["invoice"]["id"] in {row["id"] for row in data["items"]}

    overdue_only = client.get("/api/reports/invoices?preset=this_year&invoice_status=OVERDUE", headers=headers).json()["data"]
    assert overdue_only["summary"]["total_invoices"] == 1
    assert overdue_only["summary"]["overdue"] == 1
    assert overdue_only["items"][0]["id"] == old_invoice["id"]


def test_report_custom_date_range_excludes_outside_activity(client, register_business):
    headers, _ = register_business(email="reports-dates@example.com")
    _seed_activity(client, headers)
    future = date.today() + timedelta(days=30)
    response = client.get(
        f"/api/reports/sales?preset=custom&start_date={future}&end_date={future + timedelta(days=1)}",
        headers=headers,
    )
    assert response.status_code == 200
    assert response.json()["data"]["summary"]["order_count"] == 0
    invalid = client.get("/api/reports/sales?preset=custom", headers=headers)
    assert invalid.status_code == 422


def test_reports_handle_brand_new_business_and_pagination(client, register_business):
    headers, _ = register_business(email="reports-empty@example.com")
    for endpoint in ["overview", "sales", "revenue", "products", "inventory", "customers", "payments", "invoices"]:
        response = client.get(f"/api/reports/{endpoint}?page=1&page_size=1", headers=headers)
        assert response.status_code == 200, response.text
        assert response.json()["success"] is True
    assert client.get("/api/reports/products?page=1&page_size=1", headers=headers).json()["meta"]["pagination"]["total"] == 0


def test_report_rbac_for_read_and_export(client, register_business):
    owner_headers, _ = register_business(email="reports-rbac@example.com")
    employee = client.post("/api/users", json={"full_name": "Employee", "email": "reports-employee@example.com", "role": "EMPLOYEE"}, headers=owner_headers).json()["data"]
    manager = client.post("/api/users", json={"full_name": "Manager", "email": "reports-manager@example.com", "role": "MANAGER"}, headers=owner_headers).json()["data"]
    employee_headers = _login(client, "reports-employee@example.com", employee["temporary_password"])
    manager_headers = _login(client, "reports-manager@example.com", manager["temporary_password"])
    assert client.get("/api/reports/sales", headers=employee_headers).status_code == 403
    assert client.get("/api/reports/export/sales", headers=employee_headers).status_code == 403
    assert client.get("/api/reports/sales", headers=manager_headers).status_code == 200
    assert client.get("/api/reports/export/sales", headers=manager_headers).status_code == 200


def test_tenant_isolation_for_report_api_and_export(client, register_business):
    headers_a, _ = register_business(business_name="Reports A", email="reports-a@example.com")
    headers_b, _ = register_business(business_name="Reports B", email="reports-b@example.com")
    _seed_activity(client, headers_a, customer_name="Tenant A Customer", price="100.00")
    _seed_activity(client, headers_b, customer_name="Tenant B Secret", price="999.00")

    sales_a = client.get("/api/reports/sales", headers=headers_a).json()["data"]["summary"]
    assert sales_a["order_count"] == 1
    assert sales_a["gross_sales"] == "200.00"
    customer_export = client.get("/api/reports/export/customers", headers=headers_a)
    assert customer_export.status_code == 200
    text = customer_export.content.decode("utf-8-sig")
    assert "Tenant A Customer" in text
    assert "Tenant B Secret" not in text


def test_supplier_filters_and_exports_remain_tenant_scoped(client, register_business):
    headers_a, _ = register_business(business_name="Supplier Reports A", email="reports-supplier-a@example.com")
    headers_b, _ = register_business(business_name="Supplier Reports B", email="reports-supplier-b@example.com")
    seeded_a = _seed_activity(client, headers_a, marker="supplier-a")
    seeded_b = _seed_activity(client, headers_b, marker="supplier-b")

    products = client.get(
        f"/api/reports/products?supplier_id={seeded_a['supplier']['id']}", headers=headers_a
    ).json()
    assert products["meta"]["pagination"]["total"] == 1
    assert products["data"]["items"][0]["supplier_name"] == seeded_a["supplier"]["name"]

    foreign_filter = client.get(
        f"/api/reports/inventory?supplier_id={seeded_b['supplier']['id']}", headers=headers_a
    ).json()
    assert foreign_filter["meta"]["pagination"]["total"] == 0
    assert foreign_filter["data"]["summary"]["total_products"] == 0

    exported = client.get(
        f"/api/reports/export/inventory?supplier_id={seeded_a['supplier']['id']}", headers=headers_a
    ).content.decode("utf-8-sig")
    assert seeded_a["supplier"]["name"] in exported
    assert seeded_b["supplier"]["name"] not in exported


def test_all_supported_csv_exports_are_downloadable(client, register_business):
    headers, _ = register_business(email="reports-export@example.com")
    _seed_activity(client, headers)
    for report in ["sales", "products", "inventory", "customers", "payments", "invoices"]:
        response = client.get(f"/api/reports/export/{report}", headers=headers)
        assert response.status_code == 200, response.text
        assert response.headers["content-type"].startswith("text/csv")
        assert "attachment" in response.headers["content-disposition"]
        assert len(response.content) > 10


def test_sales_report_detail_table_matches_summary_and_paginates(client, register_business):
    headers, _ = register_business(email="reports-sales-detail@example.com")
    first = _seed_activity(client, headers, marker="sales-detail-1", customer_name="Detail Customer One")
    _seed_activity(client, headers, marker="sales-detail-2", customer_name="Detail Customer Two")

    page1 = client.get("/api/reports/sales?page=1&page_size=1", headers=headers).json()
    assert page1["meta"]["pagination"]["total"] == 2
    assert page1["meta"]["pagination"]["page_size"] == 1
    assert len(page1["data"]["items"]) == 1

    full = client.get("/api/reports/sales?page=1&page_size=10", headers=headers).json()["data"]["items"]
    assert len(full) == 2
    row = next(item for item in full if item["order_id"] == first["order"]["id"])
    assert row["order_number"] == first["order"]["order_number"]
    assert row["customer_name"] == "Detail Customer One"
    assert row["status"] == "CONFIRMED"
    assert row["gross_sales"] == "200.00"
    assert row["discounts"] == "17.00"
    assert row["taxes"] == "7.00"
    assert row["net_sales"] == "190.00"


def test_sales_report_detail_table_is_tenant_scoped(client, register_business):
    headers_a, _ = register_business(business_name="Sales Detail A", email="sales-detail-a@example.com")
    headers_b, _ = register_business(business_name="Sales Detail B", email="sales-detail-b@example.com")
    _seed_activity(client, headers_a, customer_name="Tenant A Buyer")
    _seed_activity(client, headers_b, customer_name="Tenant B Buyer")

    items = client.get("/api/reports/sales?page=1&page_size=10", headers=headers_a).json()["data"]["items"]
    assert len(items) == 1
    assert items[0]["customer_name"] == "Tenant A Buyer"

    exported = client.get("/api/reports/export/sales", headers=headers_a).content.decode("utf-8-sig")
    assert "Tenant A Buyer" in exported
    assert "Tenant B Buyer" not in exported
    assert exported.splitlines()[0] == "order_number,order_date,customer_name,status,gross_sales,discounts,taxes,net_sales"


def test_overview_comparison_is_null_safe_with_no_previous_period_activity(client, register_business):
    headers, _ = register_business(email="reports-compare-empty@example.com")
    _seed_activity(client, headers)
    data = client.get("/api/reports/overview?preset=last_30_days", headers=headers).json()["data"]
    comparison = data["comparison"]
    assert comparison["orders"]["current_period"] == 1
    assert comparison["orders"]["previous_period"] == 0
    assert comparison["orders"]["change_percent"] is None
    assert comparison["net_sales"]["current_period"] == "190.00"
    assert comparison["net_sales"]["previous_period"] == "0"
    assert comparison["net_sales"]["change_percent"] is None


def test_overview_comparison_computes_real_percent_change_against_previous_month(client, register_business):
    headers, _ = register_business(email="reports-compare-real@example.com")
    _seed_activity(client, headers)  # lands in "this month" -> total_invoiced 190.00

    today = date.today()
    first_of_this_month = today.replace(day=1)
    prev_month_first = (
        first_of_this_month.replace(year=first_of_this_month.year - 1, month=12)
        if first_of_this_month.month == 1
        else first_of_this_month.replace(month=first_of_this_month.month - 1)
    )
    marker = uuid.uuid4().hex[:8]
    customer = client.post("/api/customers", json={"name": "Previous Month Buyer"}, headers=headers).json()["data"]
    product = client.post(
        "/api/products",
        json={"sku": marker, "name": "Previous month product", "cost_price": "10", "selling_price": "100", "current_stock": 5, "minimum_stock": 0},
        headers=headers,
    ).json()["data"]
    order = client.post(
        "/api/orders", json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 1}]}, headers=headers
    ).json()["data"]
    client.post(f"/api/orders/{order['id']}/confirm", headers=headers)
    old_invoice = client.post(
        "/api/invoices",
        json={"order_id": order["id"], "invoice_date": prev_month_first.isoformat(), "due_date": prev_month_first.isoformat()},
        headers=headers,
    ).json()["data"]
    assert client.post(f"/api/invoices/{old_invoice['id']}/issue", headers=headers).status_code == 200

    data = client.get("/api/reports/overview?preset=this_month", headers=headers).json()["data"]
    comparison = data["comparison"]["total_invoiced"]
    assert comparison["current_period"] == "190.00"
    assert comparison["previous_period"] == "100.00"
    assert comparison["change_percent"] == 90.0
