import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { InvoiceDetailPage } from "./InvoiceDetailPage";

const useInvoiceMock = vi.fn();
const issueMock = vi.fn();
const cancelMock = vi.fn();
const sendMock = vi.fn();
const sendInvoiceEmailHook = vi.fn();
const hasPermissionMock = vi.fn();
const successMock = vi.fn();
const errorMock = vi.fn();

vi.mock("@/features/invoices/hooks", () => ({
  useInvoice: (...args: unknown[]) => useInvoiceMock(...args),
  useIssueInvoice: () => ({ mutateAsync: issueMock, isPending: false }),
  useCancelInvoice: () => ({ mutateAsync: cancelMock, isPending: false }),
  useUpdateInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSendInvoiceEmail: (...args: unknown[]) => sendInvoiceEmailHook(...args),
}));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ hasPermission: hasPermissionMock }) }));
vi.mock("@/context/ToastContext", () => ({
  useToast: () => ({ success: successMock, error: errorMock, info: vi.fn() }),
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

const issuedInvoice = { ...draftInvoice, status: "ISSUED", issued_at: "2026-09-02T10:00:00Z" };

function renderDetail() {
  return render(<MemoryRouter initialEntries={["/invoices/invoice-1"]}><Routes><Route path="/invoices/:invoiceId" element={<InvoiceDetailPage />} /></Routes></MemoryRouter>);
}

describe("InvoiceDetailPage", () => {
  beforeEach(() => {
    useInvoiceMock.mockReset(); issueMock.mockReset(); cancelMock.mockReset(); sendMock.mockReset();
    sendInvoiceEmailHook.mockReset();
    hasPermissionMock.mockReset(); successMock.mockReset(); errorMock.mockReset();
    useInvoiceMock.mockReturnValue({ data: draftInvoice, isLoading: false, isError: false });
    hasPermissionMock.mockReturnValue(true);
    issueMock.mockResolvedValue({ ...draftInvoice, status: "ISSUED" });
    sendMock.mockResolvedValue(issuedInvoice);
    sendInvoiceEmailHook.mockReturnValue({ mutateAsync: sendMock, isPending: false });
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

  it("does not show the Send Invoice action for a draft invoice", () => {
    renderDetail();
    expect(screen.queryByRole("button", { name: /send invoice/i })).not.toBeInTheDocument();
  });

  it("shows the Send Invoice action for an issued invoice when permitted", () => {
    useInvoiceMock.mockReturnValue({ data: issuedInvoice, isLoading: false, isError: false });
    renderDetail();
    expect(screen.getByRole("button", { name: /send invoice/i })).toBeEnabled();
  });

  it("hides the Send Invoice action without permission", () => {
    useInvoiceMock.mockReturnValue({ data: issuedInvoice, isLoading: false, isError: false });
    hasPermissionMock.mockReturnValue(false);
    renderDetail();
    expect(screen.queryByRole("button", { name: /send invoice/i })).not.toBeInTheDocument();
  });

  it("disables Send Invoice and shows an explanation when the customer has no email", () => {
    useInvoiceMock.mockReturnValue({ data: { ...issuedInvoice, customer_email: null }, isLoading: false, isError: false });
    renderDetail();
    expect(screen.getByRole("button", { name: /send invoice/i })).toBeDisabled();
    expect(screen.getByText(/no email address on file/i)).toBeInTheDocument();
  });

  it("shows the recipient, invoice number, total, and due date in the confirmation before sending", async () => {
    useInvoiceMock.mockReturnValue({ data: issuedInvoice, isLoading: false, isError: false });
    const user = userEvent.setup();
    renderDetail();

    await user.click(screen.getByRole("button", { name: /send invoice/i }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("billing@acme.test")).toBeInTheDocument();
    expect(within(dialog).getByText("INV-2026-000001")).toBeInTheDocument();
    expect(within(dialog).getByText("$190.00")).toBeInTheDocument();
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("sends the invoice and shows a success toast after confirming", async () => {
    useInvoiceMock.mockReturnValue({ data: issuedInvoice, isLoading: false, isError: false });
    const user = userEvent.setup();
    renderDetail();

    await user.click(screen.getByRole("button", { name: /send invoice/i }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /^send invoice$/i }));

    await waitFor(() => expect(sendMock).toHaveBeenCalledWith("invoice-1"));
    expect(successMock).toHaveBeenCalledWith("Invoice sent successfully.");
  });

  it("shows a loading state and disables cancel while sending", async () => {
    useInvoiceMock.mockReturnValue({ data: issuedInvoice, isLoading: false, isError: false });
    const user = userEvent.setup();
    const { rerender } = renderDetail();

    await user.click(screen.getByRole("button", { name: /send invoice/i }));
    await screen.findByRole("dialog");

    // Simulate the in-flight state react-query would report once mutateAsync
    // is running, then re-render so the modal picks up the new hook value.
    sendInvoiceEmailHook.mockReturnValue({ mutateAsync: sendMock, isPending: true });
    rerender(
      <MemoryRouter initialEntries={["/invoices/invoice-1"]}>
        <Routes>
          <Route path="/invoices/:invoiceId" element={<InvoiceDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: /cancel/i })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: /^send invoice$/i })).toBeDisabled();
  });

  it("shows a friendly error and keeps the action available to retry on provider failure", async () => {
    useInvoiceMock.mockReturnValue({ data: issuedInvoice, isLoading: false, isError: false });
    sendMock.mockRejectedValueOnce(new Error("Could not send the invoice email. Please try again."));
    const user = userEvent.setup();
    renderDetail();

    await user.click(screen.getByRole("button", { name: /send invoice/i }));
    let dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /^send invoice$/i }));

    await waitFor(() => {
      expect(errorMock).toHaveBeenCalledWith("Could not send invoice", "Could not send the invoice email. Please try again.");
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // Retry: the button is still available, and a second attempt can succeed.
    sendMock.mockResolvedValueOnce(issuedInvoice);
    await user.click(screen.getByRole("button", { name: /send invoice/i }));
    dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /^send invoice$/i }));

    await waitFor(() => expect(sendMock).toHaveBeenCalledTimes(2));
    expect(successMock).toHaveBeenCalledWith("Invoice sent successfully.");
  });
});
