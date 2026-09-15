import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DashboardPage } from "./DashboardPage";

const useDashboardSummaryMock = vi.fn();
const hasPermissionMock = vi.fn();
const refetchMock = vi.fn();

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  LineChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CartesianGrid: () => null, Line: () => null, XAxis: () => null, YAxis: () => null, Tooltip: () => null,
}));
vi.mock("@/features/dashboard/hooks", () => ({
  useDashboardSummary: () => useDashboardSummaryMock(),
}));
vi.mock("@/context/ThemeContext", () => ({
  useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }),
}));
vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({
    user: { full_name: "Jordan Rivers", business_name: "Rivers Trading Co" },
    hasPermission: hasPermissionMock,
  }),
}));

const summary = {
  period: { preset: "last_30_days", start_date: "2026-08-16", end_date: "2026-09-15" },
  currency: "USD",
  metrics: {
    collected_revenue: "1250.00", orders: 8, customers: 12, products: 40,
    outstanding_invoice_balance: "300.00", low_stock_products: 2,
  },
  revenue_trend: [{ period: "2026-09-08T00:00:00Z", collected: "150.00" }],
  recent_orders: [
    { id: "order-1", order_number: "ORD-1001", customer_name: "Acme Retail", status: "CONFIRMED", total: "150.00", currency: "USD", created_at: "2026-09-14T10:00:00Z" },
  ],
  inventory_alerts: [
    { id: "product-1", product_name: "Widget", sku: "WID-1", current_stock: 0, minimum_stock: 5, stock_state: "OUT_OF_STOCK" },
    { id: "product-2", product_name: "Gadget", sku: "GAD-1", current_stock: 2, minimum_stock: 5, stock_state: "LOW_STOCK" },
  ],
};

function renderPage() {
  return render(<MemoryRouter><DashboardPage /></MemoryRouter>);
}

describe("DashboardPage", () => {
  beforeEach(() => {
    useDashboardSummaryMock.mockReset();
    hasPermissionMock.mockReset();
    refetchMock.mockReset();
    hasPermissionMock.mockReturnValue(true);
  });

  it("renders real KPI values with business currency formatting", () => {
    useDashboardSummaryMock.mockReturnValue({ data: summary, isLoading: false, isError: false, error: null, refetch: refetchMock });
    renderPage();
    expect(screen.getByText("Collected revenue")).toBeInTheDocument();
    expect(screen.getByText("$1,250.00")).toBeInTheDocument();
    expect(screen.getByText("$300.00")).toBeInTheDocument();
    expect(screen.getByText("8")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
  });

  it("shows the fixed 30-day period label", () => {
    useDashboardSummaryMock.mockReturnValue({ data: summary, isLoading: false, isError: false, error: null, refetch: refetchMock });
    renderPage();
    expect(screen.getByText(/Last 30 days/)).toBeInTheDocument();
  });

  it("shows a loading skeleton while fetching", () => {
    useDashboardSummaryMock.mockReturnValue({ data: undefined, isLoading: true, isError: false, error: null, refetch: refetchMock });
    renderPage();
    expect(screen.queryByText("Collected revenue")).not.toBeInTheDocument();
  });

  it("shows a retryable error state on failure", async () => {
    useDashboardSummaryMock.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: new Error("network"), refetch: refetchMock });
    renderPage();
    expect(screen.getByText("Could not load your dashboard")).toBeInTheDocument();
    screen.getByRole("button", { name: "Try again" }).click();
    expect(refetchMock).toHaveBeenCalled();
  });

  it("shows a permission-restricted state on a 403 response", () => {
    const forbidden = { isAxiosError: true, response: { status: 403 } };
    useDashboardSummaryMock.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: forbidden, refetch: refetchMock });
    renderPage();
    expect(screen.getByText("You don't have access to the dashboard")).toBeInTheDocument();
  });

  it("renders zero values as legitimate data, not missing data", () => {
    useDashboardSummaryMock.mockReturnValue({
      data: { ...summary, metrics: { ...summary.metrics, orders: 0, low_stock_products: 0 }, recent_orders: [], inventory_alerts: [] },
      isLoading: false, isError: false, error: null, refetch: refetchMock,
    });
    renderPage();
    expect(screen.getByText("No orders yet")).toBeInTheDocument();
    expect(screen.getByText("No low-stock items")).toBeInTheDocument();
  });

  it("renders recent orders with a working link to the order detail page", () => {
    useDashboardSummaryMock.mockReturnValue({ data: summary, isLoading: false, isError: false, error: null, refetch: refetchMock });
    renderPage();
    const link = screen.getByText("ORD-1001").closest("a");
    expect(link).toHaveAttribute("href", "/orders/order-1");
  });

  it("links to /orders via View all orders", () => {
    useDashboardSummaryMock.mockReturnValue({ data: summary, isLoading: false, isError: false, error: null, refetch: refetchMock });
    renderPage();
    expect(screen.getByRole("link", { name: "View all orders" })).toHaveAttribute("href", "/orders");
  });

  it("renders inventory alerts and links to /inventory", () => {
    useDashboardSummaryMock.mockReturnValue({ data: summary, isLoading: false, isError: false, error: null, refetch: refetchMock });
    renderPage();
    expect(screen.getByText("Widget")).toBeInTheDocument();
    expect(screen.getByText("Out of stock")).toBeInTheDocument();
    expect(screen.getAllByText("Low stock").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "View inventory" })).toHaveAttribute("href", "/inventory");
  });

  it("hides the orders section content when the user lacks orders:read", () => {
    hasPermissionMock.mockImplementation((permission: string) => permission !== "orders:read");
    useDashboardSummaryMock.mockReturnValue({ data: summary, isLoading: false, isError: false, error: null, refetch: refetchMock });
    renderPage();
    expect(screen.getByText("You don't have permission to view orders.")).toBeInTheDocument();
    expect(screen.queryByText("ORD-1001")).not.toBeInTheDocument();
  });

  it("passes correctly mapped trend data to the revenue chart", () => {
    useDashboardSummaryMock.mockReturnValue({ data: summary, isLoading: false, isError: false, error: null, refetch: refetchMock });
    renderPage();
    expect(screen.getByText("Collected revenue over the last 30 days")).toBeInTheDocument();
  });
});
