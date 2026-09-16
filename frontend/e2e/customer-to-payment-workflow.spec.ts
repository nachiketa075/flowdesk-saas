import { expect, test } from "@playwright/test";

/**
 * End-to-end verification of the full Customer -> Product/Stock -> Order ->
 * Invoice -> Payment -> Updated-summaries workflow against a real backend and
 * a disposable Postgres database (see e2e/README.md for how to start the
 * stack this spec runs against).
 *
 * Each run registers a brand-new, isolated business/tenant, so every
 * financial and count assertion below can use exact expected values instead
 * of comparing against a mutable baseline.
 */

const API_BASE_URL = process.env.E2E_API_URL ?? "http://localhost:8010";

function unique(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

test.describe.configure({ mode: "serial" });

test("customer -> product/stock -> order -> invoice -> payment -> updated summaries", async ({ page, request }) => {
  const run = unique("e2e");
  const email = `${run}@example.com`;
  const password = "SuperSecret1";
  const customerName = `Ava Turner ${run}`;
  const productSku = `SKU-${run}`;
  const productName = `Test Widget ${run}`;

  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  const failedRequests: string[] = [];
  page.on("requestfailed", (req) => failedRequests.push(`${req.method()} ${req.url()} - ${req.failure()?.errorText}`));
  page.on("response", (response) => {
    if (response.url().includes("/api/") && response.status() >= 500) {
      failedRequests.push(`${response.request().method()} ${response.url()} - ${response.status()}`);
    }
  });

  // ---- 1. Register (creates a fresh isolated tenant) and sign in ----
  await page.goto("/register");
  await page.getByLabel("Business name").fill(`FlowDesk E2E ${run}`);
  await page.getByLabel("Your full name").fill("E2E Owner");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();

  // Warm the Dashboard cache now (fresh tenant, so everything is exactly zero)
  // so the later re-visit after payment genuinely exercises cache invalidation
  // rather than a first-ever fetch.
  await expect(page.getByText("Collected revenue", { exact: true })).toBeVisible();
  await expect(page.locator("text=$0.00").first()).toBeVisible();

  // ---- 2. Create a customer ----
  await page.getByRole("link", { name: "Customers" }).click();
  await expect(page).toHaveURL(/\/customers$/);
  await page.getByRole("button", { name: "Add customer" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill(customerName);
  await page.getByRole("dialog").getByRole("button", { name: "Create customer" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("link", { name: customerName })).toBeVisible();

  // ---- 3. Create a product with known price and stock ----
  await page.getByRole("link", { name: "Products" }).click();
  await expect(page).toHaveURL(/\/products$/);
  await page.getByRole("button", { name: "Add product" }).click();
  const productDialog = page.getByRole("dialog");
  await productDialog.getByLabel("SKU").fill(productSku);
  await productDialog.getByLabel("Name").fill(productName);
  await productDialog.getByLabel("Cost price").fill("40");
  await productDialog.getByLabel("Selling price").fill("100");
  await productDialog.getByLabel("Initial stock").fill("10");
  await productDialog.getByLabel("Minimum stock").fill("2");
  await productDialog.getByRole("button", { name: "Create product" }).click();
  await expect(productDialog).toBeHidden();
  await expect(page.getByRole("link", { name: productName })).toBeVisible();
  await expect(page.getByRole("row", { name: new RegExp(productName) })).toContainText("10");

  // ---- 4. Create an order for that customer/product ----
  // Exact match is required: the sidebar also has a "Purchase Orders" link,
  // whose accessible name otherwise satisfies a non-exact "Orders" match too.
  await page.getByRole("navigation").getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page).toHaveURL(/\/orders$/);
  await page.getByRole("button", { name: "New order" }).click();
  const orderDialog = page.getByRole("dialog");
  await orderDialog.getByLabel("Customer").selectOption({ label: customerName });
  await orderDialog.getByLabel("Product").selectOption({ label: `${productName} (10 unit in stock)` });
  await orderDialog.getByLabel("Qty").fill("2");
  await expect(orderDialog.getByLabel("Unit price")).toHaveValue("100");
  await orderDialog.getByRole("button", { name: "Create order" }).click();
  await expect(orderDialog).toBeHidden();

  const orderRow = page.getByRole("row", { name: new RegExp(customerName) });
  await expect(orderRow).toBeVisible();
  await orderRow.getByRole("link").first().click();
  await expect(page).toHaveURL(/\/orders\/[a-f0-9-]+$/);
  const orderUrl = page.url();
  const orderId = orderUrl.split("/orders/")[1];

  // ---- 5. Move the order through the transition needed for invoicing ----
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(page.getByText("CONFIRMED", { exact: true })).toBeVisible();

  // Stock only decreases on confirmation, not at order creation.
  await page.getByRole("link", { name: "Products" }).click();
  await expect(page.getByRole("row", { name: new RegExp(productName) })).toContainText("8");
  await page.goto(orderUrl);

  // ---- 6. Create and issue an invoice through the UI ----
  await page.getByRole("button", { name: "Generate invoice" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Generate invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/[a-f0-9-]+$/);
  const invoiceUrl = page.url();
  const invoiceId = invoiceUrl.split("/invoices/")[1];

  await expect(page.getByText("DRAFT", { exact: true })).toBeVisible();
  await expect(totalsRow(page, "Total")).toContainText("$200.00");
  await expect(totalsRow(page, "Balance due")).toContainText("$200.00");

  await page.getByRole("button", { name: "Issue invoice" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Issue invoice" }).click();
  await expect(page.getByText("ISSUED", { exact: true })).toBeVisible();

  // ---- 7. Record a partial payment through the supported UI ----
  await page.goto(orderUrl);
  await page.getByRole("button", { name: "Record payment" }).click();
  const paymentDialog = page.getByRole("dialog");
  await expect(paymentDialog).toContainText("Balance due: $200.00");
  await paymentDialog.getByLabel("Amount").fill("80");
  await paymentDialog.getByRole("button", { name: "Record payment" }).click();
  await expect(paymentDialog).toBeHidden();

  // ---- 8. Verify invoice paid amount and remaining balance ----
  await expect(page.getByText("Amount paid")).toBeVisible();
  await expect(page.locator("dd", { hasText: "$80.00" })).toBeVisible();
  await expect(page.locator("dd", { hasText: "$120.00" })).toBeVisible();

  await page.goto(invoiceUrl);
  await expect(page.getByText("PARTIALLY PAID", { exact: false })).toBeVisible();
  await expect(totalsRow(page, "Paid")).toContainText("$80.00");
  await expect(totalsRow(page, "Balance due")).toContainText("$120.00");

  // Persistence across a real reload, not just client-side cache.
  await page.reload();
  await expect(totalsRow(page, "Paid")).toContainText("$80.00");
  await expect(totalsRow(page, "Balance due")).toContainText("$120.00");

  // ---- 9. Record and complete the remaining payment ----
  await page.goto(orderUrl);
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByRole("dialog")).toContainText("Balance due: $120.00");
  await expect(page.getByRole("dialog").getByLabel("Amount")).toHaveValue("120");
  await page.getByRole("dialog").getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  // ---- 10. Verify final reconciliation everywhere ----
  await expect(page.locator("dd", { hasText: "$200.00" }).first()).toBeVisible();
  await expect(page.getByText("PAID", { exact: true })).toBeVisible();

  await page.goto(invoiceUrl);
  await expect(page.getByText("PAID", { exact: true }).first()).toBeVisible();
  await expect(totalsRow(page, "Paid")).toContainText("$200.00");
  await expect(totalsRow(page, "Balance due")).toContainText("$0.00");
  await expect(page.getByRole("heading", { name: "Payments" })).toBeVisible();
  await expect(page.getByText("$80.00").first()).toBeVisible();
  await expect(page.getByText("$120.00").first()).toBeVisible();

  await page.reload();
  await expect(totalsRow(page, "Balance due")).toContainText("$0.00");

  // Customer financial summary, via normal navigation (no manual reload).
  await page.getByRole("link", { name: "Customers" }).click();
  await page.getByRole("link", { name: customerName }).click();
  await expect(page.getByRole("heading", { name: customerName })).toBeVisible();
  await expect(page.getByText("Total spending")).toBeVisible();
  await expect(page.getByText("$200.00").first()).toBeVisible();
  await expect(page.getByText("Outstanding balance")).toBeVisible();
  await expect(page.locator("text=$0.00").first()).toBeVisible();

  // Dashboard collected revenue, via normal navigation.
  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByText("Collected revenue", { exact: true })).toBeVisible();
  await expect(page.locator("text=$200.00").first()).toBeVisible();

  // Reports revenue for the same (default last-30-days) date range agrees.
  await page.getByRole("link", { name: "Reports" }).click();
  await page.getByRole("tab", { name: "Revenue" }).click();
  await expect(page.getByText("Total collected")).toBeVisible();
  await expect(page.locator("text=$200.00").first()).toBeVisible();

  // ---- Logout ----
  await page.getByRole("button", { name: /E2E Owner/ }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in to your account" })).toBeVisible();

  // A protected route is no longer reachable after logout.
  await page.goto(orderUrl);
  await expect(page).toHaveURL(/\/login$/);

  expect(failedRequests, `Unexpected failed/5xx API requests:\n${failedRequests.join("\n")}`).toEqual([]);
  // The very first page load always probes /auth/refresh before any session
  // exists (silent-login attempt); a 401 there is expected, not a bug.
  const meaningfulConsoleErrors = consoleErrors.filter(
    (text) => !text.includes("Download the React DevTools") && !text.includes("401 (Unauthorized)"),
  );
  expect(meaningfulConsoleErrors, `Unexpected console errors:\n${meaningfulConsoleErrors.join("\n")}`).toEqual([]);

  // ---- Small tenant-isolation check ----
  const secondEmail = `${unique("e2e-tenant-b")}@example.com`;
  const registerResponse = await request.post(`${API_BASE_URL}/api/auth/register`, {
    data: {
      business_name: `FlowDesk E2E Tenant B ${run}`,
      full_name: "Other Tenant Owner",
      email: secondEmail,
      password,
    },
  });
  expect(registerResponse.ok()).toBeTruthy();
  const otherTenantToken = (await registerResponse.json()).data.access_token as string;

  const crossTenantOrder = await request.get(`${API_BASE_URL}/api/orders/${orderId}`, {
    headers: { Authorization: `Bearer ${otherTenantToken}` },
  });
  expect(crossTenantOrder.status()).toBe(404);

  const crossTenantInvoice = await request.get(`${API_BASE_URL}/api/invoices/${invoiceId}`, {
    headers: { Authorization: `Bearer ${otherTenantToken}` },
  });
  expect(crossTenantInvoice.status()).toBe(404);

  const crossTenantOrderList = await request.get(`${API_BASE_URL}/api/orders`, {
    headers: { Authorization: `Bearer ${otherTenantToken}` },
  });
  expect(crossTenantOrderList.ok()).toBeTruthy();
  const crossTenantOrderIds = ((await crossTenantOrderList.json()).data as Array<{ id: string }>).map((o) => o.id);
  expect(crossTenantOrderIds).not.toContain(orderId);
});

function totalsRow(page: import("@playwright/test").Page, label: string) {
  return page.locator("div", { has: page.locator(`dt:text-is("${label}"), span:text-is("${label}")`) }).last();
}
