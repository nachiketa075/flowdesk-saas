import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { InvoiceDetailPage } from "./InvoiceDetailPage";

const useInvoiceMock = vi.fn();
const issueMock = vi.fn();
const cancelMock = vi.fn();
const hasPermissionMock = vi.fn();
const successMock = vi.fn();

vi.mock("@/features/invoices/hooks", () => ({
  useInvoice: (...args: unknown[]) => useInvoiceMock(...args),
  useIssueInvoice: () => ({ mutateAsync: issueMock, isPending: false }),
  useCancelInvoice: () => ({ mutateAsync: cancelMock, isPending: false }),
  useUpdateInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ hasPermission: hasPermissionMock }) }));
vi.mock("@/context/ToastContext", () => ({
  useToast: () => ({ success: successMock, error: vi.fn(), info: vi.fn() }),
}));
vi.mock("@/api/invoices", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/invoices")>();
  return { ...actual, downloadInvoicePdf: vi.fn() };
});

const draftInvoice = {
  id: "invoice-1", invoice_number: "INV-2026-000001", order_id: "order-1", order_number: "ORD-2026-000001",
  customer_id: "customer-1", customer_name: "Acme Retail", status: "DRAFT", invoice_date: "2026-09-01",
  due_date: "2026-09-30", currency: "USD", total: "190.00", subtotal: "200.00", discount: "17.00",
  tax: "7.00", amount_paid: "0.00", balance_due: "190.00", notes: "Thank you", issued_at: null,
  cancelled_at: null, created_by: "user-1", customer_email: "billing@acme.test", customer_phone: null,
  customer_company: "Acme Ltd", customer_address: "10 Market St", customer_city: "Pune", customer_state: null,
  customer_country: "India", business_name: "BusinessOS Demo", business_legal_name: null,
  business_email: "hello@business.test", business_phone: null, business_address: "1 Main St", business_city: "Mumbai",
  business_state: null, business_country: "India", business_tax_id: "TAX-1",
  items: [{ id: "item-1", product_id: "product-1", item_name: "Consulting", description: "Implementation", quantity: 2, unit_price: "100.00", discount: "10.00", tax: "5.00", line_total: "195.00" }],
  payments: [], created_at: "2026-09-01T10:00:00Z", updated_at: "2026-09-01T10:00:00Z",
};

function renderDetail() {
  return render(<MemoryRouter initialEntries={["/invoices/invoice-1"]}><Routes><Route path="/invoices/:invoiceId" element={<InvoiceDetailPage />} /></Routes></MemoryRouter>);
}

describe("InvoiceDetailPage", () => {
  beforeEach(() => {
    useInvoiceMock.mockReset(); issueMock.mockReset(); cancelMock.mockReset(); hasPermissionMock.mockReset(); successMock.mockReset();
    useInvoiceMock.mockReturnValue({ data: draftInvoice, isLoading: false, isError: false });
    hasPermissionMock.mockReturnValue(true);
    issueMock.mockResolvedValue({ ...draftInvoice, status: "ISSUED" });
  });

  it("shows snapshot details, totals, and draft actions", () => {
    renderDetail();
    expect(screen.getByText("INV-2026-000001")).toBeInTheDocument();
    expect(screen.getByText("Consulting")).toBeInTheDocument();
    expect(screen.getByText("Balance due")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /issue invoice/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^edit$/i })).toBeInTheDocument();
  });

  it("confirms the issue action before invoking it", async () => {
    const user = userEvent.setup();
    renderDetail();
    await user.click(screen.getByRole("button", { name: /issue invoice/i }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /issue invoice/i }));
    expect(issueMock).toHaveBeenCalledWith("invoice-1");
    expect(successMock).toHaveBeenCalledWith("Invoice issued");
  });

  it("hides restricted actions when permission is denied", () => {
    hasPermissionMock.mockReturnValue(false);
    renderDetail();
    expect(screen.queryByRole("button", { name: /issue invoice/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /cancel invoice/i })).not.toBeInTheDocument();
  });
});
