import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CustomerDetailPage } from "./CustomerDetailPage";

const customer = { id: "c1", name: "Ada", company: null, email: null, phone: null, address: null, city: null, state: null, country: null, notes: null };
const useCustomer = vi.fn(); const useCustomerSummary = vi.fn(); const useCustomerOrders = vi.fn();
vi.mock("@/features/customers/hooks", () => ({ useCustomer: (...args: unknown[]) => useCustomer(...args), useCustomerSummary: (...args: unknown[]) => useCustomerSummary(...args), useCustomerOrders: (...args: unknown[]) => useCustomerOrders(...args) }));

function renderPage() { return render(<MemoryRouter initialEntries={["/customers/c1"]}><Routes><Route path="/customers/:customerId" element={<CustomerDetailPage />} /></Routes></MemoryRouter>); }
describe("CustomerDetailPage data", () => {
  beforeEach(() => {
    useCustomer.mockReturnValue({ data: customer, isLoading: false });
    useCustomerSummary.mockReturnValue({ data: { total_paid: "40.00", outstanding_balance: "60.00", total_orders: 1, currency: "EUR" }, isLoading: false, isError: false, refetch: vi.fn() });
    useCustomerOrders.mockReturnValue({ data: { items: [{ id: "o1", order_number: "ORD-1", customer_id: "c1", customer_name: "Ada", status: "DELIVERED", payment_status: "PARTIALLY_PAID", total: "100.00", created_at: "2026-09-01T00:00:00Z" }], meta: { page: 1, page_size: 10, total: 1, total_pages: 1 } }, isLoading: false, isError: false, refetch: vi.fn() });
  });
  it("renders real currency-aware financials and order history", () => { renderPage(); expect(screen.getByText(/€40\.00/)).toBeInTheDocument(); expect(screen.getByText(/€60\.00/)).toBeInTheDocument(); expect(screen.getByText("ORD-1")).toBeInTheDocument(); expect(screen.queryByText(/once the order management module is built/i)).not.toBeInTheDocument(); });
  it("renders the real empty history state", () => { useCustomerOrders.mockReturnValue({ data: { items: [], meta: { page: 1, page_size: 10, total: 0, total_pages: 0 } }, isLoading: false, isError: false }); renderPage(); expect(screen.getByText("No orders yet")).toBeInTheDocument(); });
  it("shows a Customer Statement action", () => {
    renderPage();
    expect(screen.getByRole("button", { name: "Customer Statement" })).toBeInTheDocument();
  });
});
