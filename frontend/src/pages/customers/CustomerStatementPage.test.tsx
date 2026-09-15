import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CustomerStatementPage } from "./CustomerStatementPage";

const useCustomerStatement = vi.fn();
const hasPermission = vi.fn();
const downloadCustomerStatementPdf = vi.fn();
const toastError = vi.fn();

vi.mock("@/features/customers/hooks", () => ({
  useCustomerStatement: (...args: unknown[]) => useCustomerStatement(...args),
}));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ hasPermission }) }));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ error: toastError, success: vi.fn(), info: vi.fn() }) }));
vi.mock("@/api/customers", () => ({
  downloadCustomerStatementPdf: (...args: unknown[]) => downloadCustomerStatementPdf(...args),
}));

const statement = {
  business: { name: "FlowDesk Retail", legal_name: null, address: "1 Main St", city: "Pune", state: "Maharashtra", country: "India", postal_code: "411001", tax_id: "GST-1" },
  customer: { id: "cust-1", name: "Ava Turner", email: "ava@example.com", phone: null, address: null, city: null, state: null, country: null },
  summary: { total_invoiced: "200.00", total_paid: "80.00", outstanding_balance: "120.00", currency: "USD" },
  generated_at: "2026-09-15T10:00:00Z",
  rows: [
    { date: "2026-09-01T00:00:00Z", type: "INVOICE_ISSUED", reference: "INV-1001", description: "Invoice INV-1001", debit: "200.00", credit: "0.00", balance: "200.00", invoice_id: "inv-1", order_id: "order-1" },
    { date: "2026-09-05T00:00:00Z", type: "PAYMENT_RECEIVED", reference: "INV-1001", description: "Payment received via Card", debit: "0.00", credit: "80.00", balance: "120.00", invoice_id: "inv-1", order_id: "order-1" },
  ],
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/customers/cust-1/statement"]}>
      <Routes>
        <Route path="/customers/:customerId/statement" element={<CustomerStatementPage />} />
        <Route path="/invoices/:invoiceId" element={<div>Invoice detail page</div>} />
        <Route path="/orders/:orderId" element={<div>Order detail page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("CustomerStatementPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hasPermission.mockReturnValue(true);
    useCustomerStatement.mockReturnValue({
      data: { statement, meta: { page: 1, page_size: 20, total: 2, total_pages: 1 } },
      isLoading: false, isError: false, refetch: vi.fn(),
    });
  });

  it("renders the statement heading and business/customer context", () => {
    renderPage();
    expect(screen.getByRole("heading", { name: /Statement.*Ava Turner/ })).toBeInTheDocument();
    expect(screen.getByText(/FlowDesk Retail/)).toBeInTheDocument();
  });

  it("renders summary metrics using the business currency", () => {
    renderPage();
    expect(screen.getByText("Total invoiced")).toBeInTheDocument();
    expect(screen.getAllByText("$200.00").length).toBeGreaterThan(0);
    expect(screen.getByText("Total paid")).toBeInTheDocument();
    expect(screen.getAllByText("$80.00").length).toBeGreaterThan(0);
    expect(screen.getByText("Outstanding balance")).toBeInTheDocument();
    expect(screen.getAllByText("$120.00").length).toBeGreaterThan(0);
  });

  it("renders real transaction rows with currency-formatted amounts", () => {
    renderPage();
    expect(screen.getByText("Invoice issued")).toBeInTheDocument();
    expect(screen.getByText("Payment received")).toBeInTheDocument();
    expect(screen.getByText("Invoice INV-1001")).toBeInTheDocument();
    expect(screen.getByText("Payment received via Card")).toBeInTheDocument();
  });

  it("links an invoice reference to the existing invoice detail route", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getAllByText("INV-1001")[0]);
    expect(await screen.findByText("Invoice detail page")).toBeInTheDocument();
  });

  it("does not link references when the user lacks invoice/order read permission", () => {
    hasPermission.mockReturnValue(false);
    renderPage();
    expect(screen.queryByRole("link", { name: "INV-1001" })).not.toBeInTheDocument();
  });

  it("shows a loading state", () => {
    useCustomerStatement.mockReturnValue({ data: undefined, isLoading: true, isError: false, refetch: vi.fn() });
    renderPage();
    expect(screen.queryByText("Total invoiced")).not.toBeInTheDocument();
  });

  it("shows an empty state when there is no statement activity", () => {
    useCustomerStatement.mockReturnValue({
      data: { statement: { ...statement, rows: [], summary: { total_invoiced: "0.00", total_paid: "0.00", outstanding_balance: "0.00", currency: "USD" } }, meta: { page: 1, page_size: 20, total: 0, total_pages: 0 } },
      isLoading: false, isError: false, refetch: vi.fn(),
    });
    renderPage();
    expect(screen.getByText("No statement activity yet")).toBeInTheDocument();
    expect(screen.getAllByText("$0.00").length).toBeGreaterThan(0);
  });

  it("shows a recoverable error state", async () => {
    const refetch = vi.fn();
    useCustomerStatement.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch });
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalled();
  });

  it("triggers the PDF download action", async () => {
    downloadCustomerStatementPdf.mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "Download PDF" }));
    await waitFor(() => expect(downloadCustomerStatementPdf).toHaveBeenCalledWith("cust-1", "Ava Turner"));
  });

  it("shows a toast when the PDF download fails", async () => {
    downloadCustomerStatementPdf.mockRejectedValue(new Error("network error"));
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "Download PDF" }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Could not download statement", "network error"));
  });
});
