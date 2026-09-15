import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PurchaseOrdersPage } from "./PurchaseOrdersPage";

const usePurchaseOrdersMock = vi.fn();
const hasPermissionMock = vi.fn();

vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ hasPermission: hasPermissionMock }) }));
vi.mock("@/features/purchaseOrders/hooks", () => ({
  usePurchaseOrders: (...args: unknown[]) => usePurchaseOrdersMock(...args),
}));
vi.mock("@/features/purchaseOrders/PurchaseOrderFormModal", () => ({ PurchaseOrderFormModal: () => null }));

const po = {
  id: "po-1",
  purchase_order_number: "PO-2026-000001",
  supplier_id: "supplier-1",
  supplier_name: "Acme Supplies",
  status: "DRAFT",
  order_date: "2026-09-01",
  expected_delivery_date: "2026-09-10",
  total: "400.00",
  currency: "USD",
  created_at: "2026-09-01T10:00:00Z",
};

describe("PurchaseOrdersPage", () => {
  beforeEach(() => {
    usePurchaseOrdersMock.mockReset();
    hasPermissionMock.mockReset();
    hasPermissionMock.mockReturnValue(true);
    usePurchaseOrdersMock.mockReturnValue({
      data: { items: [po], meta: { page: 1, page_size: 20, total: 1, total_pages: 1 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
  });

  it("renders the purchase order list with a link to the detail page", () => {
    render(<MemoryRouter><PurchaseOrdersPage /></MemoryRouter>);

    expect(screen.getByRole("link", { name: "PO-2026-000001" })).toHaveAttribute("href", "/purchase-orders/po-1");
    expect(screen.getByText("Acme Supplies")).toBeInTheDocument();
    expect(screen.getByText("DRAFT")).toBeInTheDocument();
    expect(screen.getByText("$400.00")).toBeInTheDocument();
  });

  it("shows the New purchase order button only when permitted", () => {
    const { rerender } = render(<MemoryRouter><PurchaseOrdersPage /></MemoryRouter>);
    expect(screen.getByRole("button", { name: /new purchase order/i })).toBeInTheDocument();

    hasPermissionMock.mockReturnValue(false);
    rerender(<MemoryRouter><PurchaseOrdersPage /></MemoryRouter>);
    expect(screen.queryByRole("button", { name: /new purchase order/i })).not.toBeInTheDocument();
  });

  it("passes search and status filters to the query", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><PurchaseOrdersPage /></MemoryRouter>);

    await user.type(screen.getByPlaceholderText(/search by po number/i), "Acme");
    await waitFor(() => {
      expect(usePurchaseOrdersMock.mock.calls.some(([params]) => params.search === "Acme")).toBe(true);
    });

    await user.selectOptions(screen.getByRole("combobox"), "ORDERED");
    await waitFor(() => {
      const latest = usePurchaseOrdersMock.mock.calls.at(-1)?.[0];
      expect(latest).toMatchObject({ page: 1, search: "Acme", status: "ORDERED" });
    });
  });

  it("shows a loading skeleton while fetching", () => {
    usePurchaseOrdersMock.mockReturnValue({ data: undefined, isLoading: true, isError: false, refetch: vi.fn() });
    const { container } = render(<MemoryRouter><PurchaseOrdersPage /></MemoryRouter>);
    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("shows a useful empty state", () => {
    usePurchaseOrdersMock.mockReturnValue({
      data: { items: [], meta: { page: 1, page_size: 20, total: 0, total_pages: 0 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    render(<MemoryRouter><PurchaseOrdersPage /></MemoryRouter>);
    expect(screen.getByText("No purchase orders yet")).toBeInTheDocument();
  });

  it("shows an error state with a retry action", async () => {
    const refetch = vi.fn();
    usePurchaseOrdersMock.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: new Error("Network down"), refetch });
    const user = userEvent.setup();
    render(<MemoryRouter><PurchaseOrdersPage /></MemoryRouter>);

    expect(screen.getByText(/could not load purchase orders/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(refetch).toHaveBeenCalled();
  });
});
