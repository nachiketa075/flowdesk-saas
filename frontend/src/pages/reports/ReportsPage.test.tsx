import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReportsPage } from "./ReportsPage";

const useReportMock = vi.fn();
const mutateMock = vi.fn();
const hasPermissionMock = vi.fn();

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  LineChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CartesianGrid: () => null, Line: () => null, XAxis: () => null, YAxis: () => null, Tooltip: () => null,
}));
vi.mock("@/features/reports/hooks", () => ({
  useReport: (...args: unknown[]) => useReportMock(...args),
  useExportReport: () => ({ mutate: mutateMock, isPending: false, isError: false }),
}));
vi.mock("@/context/ThemeContext", () => ({
  useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }),
}));
vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({ hasPermission: hasPermissionMock }),
}));
vi.mock("@/features/customers/hooks", () => ({
  useAllCustomers: () => ({ data: { items: [{ id: "customer-1", name: "Acme Retail" }] } }),
}));
vi.mock("@/features/categories/hooks", () => ({
  useCategories: () => ({ data: { items: [{ id: "category-1", name: "Retail" }] } }),
}));
vi.mock("@/features/suppliers/hooks", () => ({
  useAllSuppliers: () => ({ data: { items: [{ id: "supplier-1", name: "Atlas Supply" }] } }),
}));

const meta = { timezone: "UTC", currency: "USD", start: "2026-09-01T00:00:00Z", end_exclusive: "2026-10-01T00:00:00Z", preset: "last_30_days", group: "daily" };
const overview = {
  sales: { order_count: 3, units_sold: 5, gross_sales: "500.00", discounts: "10.00", taxes: "5.00", net_sales: "495.00", average_order_value: "165.00" },
  revenue: { total_invoiced: "495.00", total_collected: "300.00", outstanding: "195.00", refunds: "0.00", net_collected: "300.00", average_payment: "150.00" },
  inventory: { total_products: 4, low_stock_products: 1, out_of_stock_products: 0, inventory_value: "800.00" },
  invoices: { total_invoices: 2, draft: 0, issued: 1, partially_paid: 1, paid: 0, overdue: 0, cancelled: 0, total_invoiced: "495.00", amount_paid: "300.00", outstanding: "195.00", overdue_amount: "0.00" },
  customer_count: 2,
  sales_timeline: [{ period: "2026-09-08T00:00:00Z", net_sales: "495.00" }],
  revenue_timeline: [{ period: "2026-09-08T00:00:00Z", collected: "300.00" }],
  comparison: {
    orders: { current_period: 3, previous_period: 2, change_percent: 50 },
    net_sales: { current_period: "495.00", previous_period: "400.00", change_percent: 23.75 },
    total_invoiced: { current_period: "495.00", previous_period: "400.00", change_percent: 23.75 },
    total_collected: { current_period: "300.00", previous_period: "300.00", change_percent: 0 },
    outstanding: { current_period: "195.00", previous_period: "0", change_percent: null },
    net_collected: { current_period: "300.00", previous_period: "300.00", change_percent: 0 },
  },
};

describe("ReportsPage", () => {
  beforeEach(() => {
    mutateMock.mockReset(); hasPermissionMock.mockReset(); useReportMock.mockReset();
    hasPermissionMock.mockReturnValue(true);
    useReportMock.mockImplementation((tab: string) => {
      const tabular = tab === "products" || tab === "customers" || tab === "invoices";
      const data = tab === "invoices"
        ? { summary: overview.invoices, aging: { current: "0", days_1_30: "0", days_31_60: "0", days_61_90: "0", days_90_plus: "0" }, items: [] }
        : tabular ? { items: [] } : tab === "sales" ? { summary: overview.sales, timeline: overview.sales_timeline, items: [{ order_id: "order-1", order_number: "ORD-1", order_date: "2026-09-08T00:00:00Z", status: "CONFIRMED", customer_name: "Acme Retail", gross_sales: "500.00", discounts: "10.00", taxes: "5.00", net_sales: "495.00" }] } : overview;
      const responseMeta = tabular ? { ...meta, pagination: { page: 1, page_size: 20, total: 0, total_pages: 0 } } : meta;
      return { data: { data, meta: responseMeta }, isLoading: false, isError: false, refetch: vi.fn() };
    });
  });

  it("renders report KPIs from the API response", () => {
    render(<ReportsPage />);
    expect(screen.getByRole("heading", { name: "Reports" })).toBeInTheDocument();
    expect(screen.getByText("Net collected")).toBeInTheDocument();
    expect(screen.getByText("$300.00")).toBeInTheDocument();
    expect(screen.getByText(/Dates use UTC/i)).toBeInTheDocument();
  });

  it("switches report categories without adding routes", async () => {
    const user = userEvent.setup(); render(<ReportsPage />);
    await user.click(screen.getByRole("tab", { name: "Products" }));
    expect(screen.getByText("Product performance")).toBeInTheDocument();
    expect(screen.getByText("No records found")).toBeInTheDocument();
    expect(useReportMock.mock.calls.at(-1)?.[0]).toBe("products");
  });

  it("passes preset and custom date filters to the query", async () => {
    const user = userEvent.setup(); render(<ReportsPage />);
    await user.selectOptions(screen.getByLabelText("Date range"), "custom");
    await user.type(screen.getByLabelText("Start date"), "2026-09-01");
    await user.type(screen.getByLabelText("End date"), "2026-09-09");
    await waitFor(() => expect(useReportMock.mock.calls.at(-1)?.[1]).toMatchObject({ preset: "custom", startDate: "2026-09-01", endDate: "2026-09-09" }));
  });

  it("passes customer, category, supplier, and status filters to sales", async () => {
    const user = userEvent.setup(); render(<ReportsPage />);
    await user.click(screen.getByRole("tab", { name: "Sales" }));
    await user.selectOptions(screen.getByLabelText("Customer"), "customer-1");
    await user.selectOptions(screen.getByLabelText("Order contains category"), "category-1");
    await user.selectOptions(screen.getByLabelText("Order contains supplier"), "supplier-1");
    await user.selectOptions(screen.getByLabelText("Order status"), "DELIVERED");
    await waitFor(() => expect(useReportMock.mock.calls.at(-1)?.[1]).toMatchObject({
      customerId: "customer-1", categoryId: "category-1", supplierId: "supplier-1", orderStatus: "DELIVERED",
    }));
  });

  it("supports product and customer ranking controls", async () => {
    const user = userEvent.setup(); render(<ReportsPage />);
    await user.click(screen.getByRole("tab", { name: "Products" }));
    await user.selectOptions(screen.getByLabelText("Sort products"), "units_sold");
    await user.selectOptions(screen.getByLabelText("Sort direction"), "asc");
    expect(useReportMock.mock.calls.at(-1)?.[1]).toMatchObject({ productSort: "units_sold", sortOrder: "asc" });
    await user.click(screen.getByRole("tab", { name: "Customers" }));
    await user.selectOptions(screen.getByLabelText("Rank customers"), "frequency");
    expect(useReportMock.mock.calls.at(-1)?.[1]).toMatchObject({ customerSort: "frequency" });
  });

  it("passes effective invoice status filters to the report", async () => {
    const user = userEvent.setup(); render(<ReportsPage />);
    await user.click(screen.getByRole("tab", { name: "Invoices" }));
    await user.selectOptions(screen.getByLabelText("Invoice status"), "OVERDUE");
    expect(useReportMock.mock.calls.at(-1)?.[1]).toMatchObject({ invoiceStatus: "OVERDUE" });
  });

  it("shows API errors and provides retry", async () => {
    const refetch = vi.fn();
    useReportMock.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch });
    const user = userEvent.setup(); render(<ReportsPage />);
    expect(screen.getByText("Could not load this report")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it("renders a useful empty table state", async () => {
    const user = userEvent.setup(); render(<ReportsPage />);
    await user.click(screen.getByRole("tab", { name: "Products" }));
    expect(screen.getByText("No records found")).toBeInTheDocument();
  });

  it("shows the sales order detail table", async () => {
    const user = userEvent.setup(); render(<ReportsPage />);
    await user.click(screen.getByRole("tab", { name: "Sales" }));
    expect(screen.getByText("Order detail")).toBeInTheDocument();
    expect(screen.getByText("ORD-1")).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Acme Retail" })).toBeInTheDocument();
  });

  it("toggles previous-period comparison on overview and handles null change safely", async () => {
    const user = userEvent.setup(); render(<ReportsPage />);
    expect(screen.queryByText(/vs previous period/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Compare to previous period" }));
    expect(screen.getByText("+50% vs previous period")).toBeInTheDocument();
    expect(screen.getByText("vs previous period —")).toBeInTheDocument();
  });

  it("gates CSV export and triggers it with active filters", async () => {
    const user = userEvent.setup(); const first = render(<ReportsPage />);
    expect(screen.queryByRole("button", { name: /Export CSV/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Sales" }));
    await user.click(screen.getByRole("button", { name: /Export CSV/i }));
    expect(mutateMock).toHaveBeenCalledWith(expect.objectContaining({ report: "sales", filters: expect.objectContaining({ preset: "last_30_days" }) }));

    first.unmount();
    hasPermissionMock.mockReturnValue(false);
    render(<ReportsPage />);
    await user.click(screen.getByRole("tab", { name: "Sales" }));
    expect(screen.queryByRole("button", { name: /Export CSV/i })).not.toBeInTheDocument();
  });
});
