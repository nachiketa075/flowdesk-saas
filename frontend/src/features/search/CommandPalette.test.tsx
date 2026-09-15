import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CommandPalette } from "./CommandPalette";

const useGlobalSearch = vi.fn();
const hasPermission = vi.fn();

vi.mock("./hooks", async (original) => ({
  ...(await original<typeof import("./hooks")>()),
  useGlobalSearch: (...args: unknown[]) => useGlobalSearch(...args),
}));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ hasPermission }) }));

const emptyResponse = {
  customers: [], products: [], orders: [], invoices: [], suppliers: [],
  quotations: [], expenses: [], purchase_orders: [],
};

const SEARCH_HINT = "Search customers, products, orders, invoices, suppliers, quotations, expenses and purchase orders";

function ExpensesPageStub() {
  const location = useLocation();
  const carried = (location.state as { search?: string } | null)?.search;
  return <div>Expenses page{carried ? ` (search: ${carried})` : ""}</div>;
}

function renderPalette(onClose = vi.fn()) {
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <Routes>
        <Route path="/dashboard" element={<div>Dashboard page</div>} />
        <Route path="/customers/:customerId" element={<div>Customer detail page</div>} />
        <Route path="/quotations/:quotationId" element={<div>Quotation detail page</div>} />
        <Route path="/purchase-orders/:purchaseOrderId" element={<div>Purchase order detail page</div>} />
        <Route path="/expenses" element={<ExpensesPageStub />} />
      </Routes>
      <CommandPalette isOpen onClose={onClose} />
    </MemoryRouter>,
  );
  return screen.getByLabelText(new RegExp(SEARCH_HINT.slice(0, 20)));
}

describe("CommandPalette", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hasPermission.mockReturnValue(true);
    useGlobalSearch.mockReturnValue({ data: undefined, isFetching: false, isError: false, refetch: vi.fn() });
  });

  it("shows a hint when the query is empty", () => {
    renderPalette();
    expect(screen.getByText(`${SEARCH_HINT}.`)).toBeInTheDocument();
  });

  it("has an accessible search input", () => {
    renderPalette();
    expect(screen.getByRole("dialog", { name: "Search FlowDesk" })).toBeInTheDocument();
    expect(screen.getByLabelText(SEARCH_HINT)).toBeInTheDocument();
  });

  it("does not show results for a single character (below the minimum query length)", async () => {
    useGlobalSearch.mockReturnValue({
      data: { ...emptyResponse, customers: [{ id: "c1", type: "customer", label: "Ada", secondary: null, amount: null, currency: null }] },
      isFetching: false, isError: false, refetch: vi.fn(),
    });
    const user = userEvent.setup();
    const input = renderPalette();
    await user.type(input, "a");
    expect(screen.getByText(`${SEARCH_HINT}.`)).toBeInTheDocument();
    expect(screen.queryByText("Ada")).not.toBeInTheDocument();
  });

  it("debounces the query before searching", async () => {
    const user = userEvent.setup();
    const input = renderPalette();
    await user.type(input, "rahul");
    // Immediately after typing, the debounce hasn't fired yet.
    expect(useGlobalSearch).toHaveBeenLastCalledWith("");
    await waitFor(() => expect(useGlobalSearch).toHaveBeenLastCalledWith("rahul"), { timeout: 1000 });
  });

  it("renders grouped results", async () => {
    useGlobalSearch.mockReturnValue({
      data: {
        ...emptyResponse,
        customers: [{ id: "c1", type: "customer", label: "Rahul Traders", secondary: "rahul@example.com", amount: null, currency: null }],
        products: [{ id: "p1", type: "product", label: "Gold Ring", secondary: "SKU-102", amount: null, currency: null }],
      },
      isFetching: false, isError: false, refetch: vi.fn(),
    });
    const user = userEvent.setup();
    const input = renderPalette();
    await user.type(input, "rahul");
    expect(screen.getByText("Customers")).toBeInTheDocument();
    expect(screen.getByText("Rahul Traders")).toBeInTheDocument();
    expect(screen.getByText("Products")).toBeInTheDocument();
    expect(screen.getByText("Gold Ring")).toBeInTheDocument();
    expect(screen.getByText("SKU-102")).toBeInTheDocument();
  });

  it("shows invoice amounts formatted with currency", async () => {
    useGlobalSearch.mockReturnValue({
      data: { ...emptyResponse, invoices: [{ id: "i1", type: "invoice", label: "INV-0019", secondary: "Rahul Traders", amount: "12500.00", currency: "INR" }] },
      isFetching: false, isError: false, refetch: vi.fn(),
    });
    const user = userEvent.setup();
    const input = renderPalette();
    await user.type(input, "INV-0019");
    expect(screen.getByText("INV-0019")).toBeInTheDocument();
    expect(screen.getByText(/12,500/)).toBeInTheDocument();
  });

  it("renders the three newly added groups: quotations, expenses, and purchase orders", async () => {
    useGlobalSearch.mockReturnValue({
      data: {
        ...emptyResponse,
        quotations: [{ id: "q1", type: "quotation", label: "QUO-2026-000001", secondary: "Acme Retail", amount: "500.00", currency: "USD" }],
        expenses: [{ id: "e1", type: "expense", label: "EXP-2026-000001", secondary: "Office rent", amount: "1500.00", currency: "USD" }],
        purchase_orders: [{ id: "po1", type: "purchase_order", label: "PO-2026-000001", secondary: "Acme Supplies", amount: "400.00", currency: "USD" }],
      },
      isFetching: false, isError: false, refetch: vi.fn(),
    });
    const user = userEvent.setup();
    const input = renderPalette();
    await user.type(input, "2026");

    expect(screen.getByText("Quotations")).toBeInTheDocument();
    expect(screen.getByText("QUO-2026-000001")).toBeInTheDocument();
    expect(screen.getByText("Expenses")).toBeInTheDocument();
    expect(screen.getByText("EXP-2026-000001")).toBeInTheDocument();
    expect(screen.getByText("Purchase Orders")).toBeInTheDocument();
    expect(screen.getByText("PO-2026-000001")).toBeInTheDocument();
  });

  it("hides a group entirely when the user lacks that module's read permission", async () => {
    hasPermission.mockImplementation((permission: string) => permission !== "invoices:read");
    useGlobalSearch.mockReturnValue({
      data: { ...emptyResponse, invoices: [{ id: "i1", type: "invoice", label: "INV-0019", secondary: null, amount: "10.00", currency: "USD" }] },
      isFetching: false, isError: false, refetch: vi.fn(),
    });
    const user = userEvent.setup();
    const input = renderPalette();
    await user.type(input, "INV-0019");
    expect(screen.queryByText("Invoices")).not.toBeInTheDocument();
    expect(screen.queryByText("INV-0019")).not.toBeInTheDocument();
  });

  it.each([
    ["quotations:read", "Quotations", { id: "q1", type: "quotation", label: "QUO-2026-000001", secondary: null, amount: null, currency: null }],
    ["expenses:read", "Expenses", { id: "e1", type: "expense", label: "EXP-2026-000001", secondary: null, amount: null, currency: null }],
    ["purchase_orders:read", "Purchase Orders", { id: "po1", type: "purchase_order", label: "PO-2026-000001", secondary: null, amount: null, currency: null }],
  ] as const)("hides the %s group when the user lacks %s", async (permission, groupLabel, item) => {
    hasPermission.mockImplementation((p: string) => p !== permission);
    const key = permission.split(":")[0] as "quotations" | "expenses" | "purchase_orders";
    useGlobalSearch.mockReturnValue({
      data: { ...emptyResponse, [key]: [item] },
      isFetching: false, isError: false, refetch: vi.fn(),
    });
    const user = userEvent.setup();
    const input = renderPalette();
    await user.type(input, item.label);
    expect(screen.queryByText(groupLabel)).not.toBeInTheDocument();
    expect(screen.queryByText(item.label)).not.toBeInTheDocument();
  });

  it("shows a loading indicator while fetching", async () => {
    useGlobalSearch.mockReturnValue({
      data: { ...emptyResponse, customers: [{ id: "c1", type: "customer", label: "Ada", secondary: null, amount: null, currency: null }] },
      isFetching: true, isError: false, refetch: vi.fn(),
    });
    const user = userEvent.setup();
    const input = renderPalette();
    await user.type(input, "ada");
    expect(screen.getByText("Searching…")).toBeInTheDocument();
  });

  it("shows a no-results state", async () => {
    useGlobalSearch.mockReturnValue({ data: emptyResponse, isFetching: false, isError: false, refetch: vi.fn() });
    const user = userEvent.setup();
    const input = renderPalette();
    await user.type(input, "zzz");
    expect(screen.getByText("No results found")).toBeInTheDocument();
  });

  it("shows a retryable error state without closing the palette", async () => {
    const refetch = vi.fn();
    useGlobalSearch.mockReturnValue({ data: undefined, isFetching: false, isError: true, refetch });
    const user = userEvent.setup();
    const input = renderPalette();
    await user.type(input, "rahul");
    expect(screen.getByText("Search is unavailable right now.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("clicking a result navigates to its detail route and closes the palette", async () => {
    useGlobalSearch.mockReturnValue({
      data: { ...emptyResponse, customers: [{ id: "cust-9", type: "customer", label: "Ada Retail", secondary: "ada@example.com", amount: null, currency: null }] },
      isFetching: false, isError: false, refetch: vi.fn(),
    });
    const onClose = vi.fn();
    const user = userEvent.setup();
    const input = renderPalette(onClose);
    await user.type(input, "ada");
    await user.click(screen.getByText("Ada Retail"));
    expect(await screen.findByText("Customer detail page")).toBeInTheDocument();
    expect(onClose).toHaveBeenCalled();
  });

  it("clicking a quotation result navigates to /quotations/:id", async () => {
    useGlobalSearch.mockReturnValue({
      data: { ...emptyResponse, quotations: [{ id: "quo-9", type: "quotation", label: "QUO-2026-000009", secondary: "Acme Retail", amount: null, currency: null }] },
      isFetching: false, isError: false, refetch: vi.fn(),
    });
    const user = userEvent.setup();
    const input = renderPalette();
    await user.type(input, "QUO-2026-000009");
    await user.click(screen.getByText("QUO-2026-000009"));
    expect(await screen.findByText("Quotation detail page")).toBeInTheDocument();
  });

  it("clicking a purchase order result navigates to /purchase-orders/:id", async () => {
    useGlobalSearch.mockReturnValue({
      data: { ...emptyResponse, purchase_orders: [{ id: "po-9", type: "purchase_order", label: "PO-2026-000009", secondary: "Acme Supplies", amount: null, currency: null }] },
      isFetching: false, isError: false, refetch: vi.fn(),
    });
    const user = userEvent.setup();
    const input = renderPalette();
    await user.type(input, "PO-2026-000009");
    await user.click(screen.getByText("PO-2026-000009"));
    expect(await screen.findByText("Purchase order detail page")).toBeInTheDocument();
  });

  it("clicking an expense result navigates to /expenses and carries the expense number to pre-fill its search", async () => {
    useGlobalSearch.mockReturnValue({
      data: { ...emptyResponse, expenses: [{ id: "exp-9", type: "expense", label: "EXP-2026-000009", secondary: "Office rent", amount: null, currency: null }] },
      isFetching: false, isError: false, refetch: vi.fn(),
    });
    const user = userEvent.setup();
    const input = renderPalette();
    await user.type(input, "EXP-2026-000009");
    await user.click(screen.getByText("EXP-2026-000009"));
    expect(await screen.findByText("Expenses page (search: EXP-2026-000009)")).toBeInTheDocument();
  });

  it("Enter opens the active result", async () => {
    useGlobalSearch.mockReturnValue({
      data: { ...emptyResponse, customers: [{ id: "cust-9", type: "customer", label: "Ada Retail", secondary: null, amount: null, currency: null }] },
      isFetching: false, isError: false, refetch: vi.fn(),
    });
    const user = userEvent.setup();
    const input = renderPalette();
    await user.type(input, "ada{Enter}");
    expect(await screen.findByText("Customer detail page")).toBeInTheDocument();
  });

  it("keyboard arrow navigation still works across a mixed set of groups including the new ones", async () => {
    useGlobalSearch.mockReturnValue({
      data: {
        ...emptyResponse,
        customers: [{ id: "cust-1", type: "customer", label: "Ada Retail", secondary: null, amount: null, currency: null }],
        quotations: [{ id: "quo-1", type: "quotation", label: "QUO-2026-000001", secondary: null, amount: null, currency: null }],
      },
      isFetching: false, isError: false, refetch: vi.fn(),
    });
    const user = userEvent.setup();
    const input = renderPalette();
    await user.type(input, "2026");
    // Two ArrowDown presses move focus from customer (index 0) to quotation (index 1).
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(await screen.findByText("Quotation detail page")).toBeInTheDocument();
  });

  it("Escape closes the palette", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderPalette(onClose);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });

  it("does not render when closed", () => {
    render(
      <MemoryRouter>
        <CommandPalette isOpen={false} onClose={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
