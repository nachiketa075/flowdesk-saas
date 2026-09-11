import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { InvoicesPage } from "./InvoicesPage";

const useInvoicesMock = vi.fn();
vi.mock("@/features/invoices/hooks", () => ({ useInvoices: (...args: unknown[]) => useInvoicesMock(...args) }));

const invoice = {
  id: "invoice-1",
  invoice_number: "INV-2026-000001",
  order_id: "order-1",
  order_number: "ORD-2026-000001",
  customer_id: "customer-1",
  customer_name: "Acme Retail",
  status: "PARTIALLY_PAID",
  invoice_date: "2026-09-01",
  due_date: "2026-09-30",
  currency: "USD",
  total: "500.00",
  amount_paid: "200.00",
  balance_due: "300.00",
  created_at: "2026-09-01T10:00:00Z",
};

describe("InvoicesPage", () => {
  beforeEach(() => {
    useInvoicesMock.mockReset();
    useInvoicesMock.mockReturnValue({
      data: { items: [invoice], meta: { page: 1, page_size: 20, total: 1, total_pages: 1 } },
      isLoading: false,
      isError: false,
    });
  });

  it("renders invoice balances and links", () => {
    render(<MemoryRouter><InvoicesPage /></MemoryRouter>);

    expect(screen.getByRole("link", { name: "INV-2026-000001" })).toHaveAttribute("href", "/invoices/invoice-1");
    expect(screen.getByText("Acme Retail")).toBeInTheDocument();
    expect(screen.getByText("PARTIALLY PAID")).toBeInTheDocument();
    expect(screen.getByText("$300.00")).toBeInTheDocument();
  });

  it("passes search and status filters to the query", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><InvoicesPage /></MemoryRouter>);

    await user.type(screen.getByPlaceholderText(/search invoice or customer/i), "Acme");
    await waitFor(() => {
      expect(useInvoicesMock.mock.calls.some(([params]) => params.search === "Acme")).toBe(true);
    });
    await user.selectOptions(screen.getAllByRole("combobox")[0], "OVERDUE");

    await waitFor(() => {
      const latest = useInvoicesMock.mock.calls.at(-1)?.[0];
      expect(latest).toMatchObject({ page: 1, search: "Acme", status: "OVERDUE" });
    });
  });

  it("shows a useful empty state", () => {
    useInvoicesMock.mockReturnValue({
      data: { items: [], meta: { page: 1, page_size: 20, total: 0, total_pages: 0 } },
      isLoading: false,
      isError: false,
    });
    render(<MemoryRouter><InvoicesPage /></MemoryRouter>);
    expect(screen.getByText("No invoices yet")).toBeInTheDocument();
    expect(screen.getByText(/generate an invoice from an order/i)).toBeInTheDocument();
  });
});
