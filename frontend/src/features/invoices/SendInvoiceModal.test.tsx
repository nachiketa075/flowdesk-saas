import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SendInvoiceModal } from "./SendInvoiceModal";
import type { Invoice } from "@/types/invoice";

const sendMock = vi.fn();
const success = vi.fn();
const toastError = vi.fn();

vi.mock("./hooks", () => ({ useSendInvoiceEmail: () => ({ mutateAsync: sendMock, isPending: false }) }));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ success, error: toastError }) }));

const invoice = {
  id: "invoice-1",
  invoice_number: "INV-2026-000001",
  order_id: "order-1",
  order_number: "ORD-2026-000001",
  customer_id: "customer-1",
  customer_name: "Acme Retail",
  status: "ISSUED" as const,
  invoice_date: "2026-09-01",
  due_date: "2026-09-30",
  currency: "USD",
  total: "190.00",
  subtotal: "200.00",
  discount: "17.00",
  tax: "7.00",
  amount_paid: "0.00",
  balance_due: "190.00",
  notes: null,
  issued_at: "2026-09-02T10:00:00Z",
  cancelled_at: null,
  created_by: "user-1",
  customer_email: "billing@acme.test",
  customer_phone: null,
  customer_company: "Acme Ltd",
  customer_address: null,
  customer_city: null,
  customer_state: null,
  customer_country: null,
  business_name: "BusinessOS Demo",
  business_legal_name: null,
  business_email: "hello@business.test",
  business_phone: null,
  business_address: null,
  business_city: null,
  business_state: null,
  business_country: null,
  business_tax_id: null,
  items: [],
  payments: [],
  created_at: "2026-09-01T10:00:00Z",
  updated_at: "2026-09-01T10:00:00Z",
} satisfies Invoice;

describe("SendInvoiceModal", () => {
  beforeEach(() => {
    sendMock.mockReset();
    success.mockReset();
    toastError.mockReset();
    sendMock.mockResolvedValue(invoice);
  });

  it("renders nothing when there is no invoice", () => {
    const { container } = render(<SendInvoiceModal isOpen onClose={vi.fn()} invoice={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the recipient, invoice number, total, and due date", () => {
    render(<SendInvoiceModal isOpen onClose={vi.fn()} invoice={invoice} />);
    expect(screen.getByText("billing@acme.test")).toBeInTheDocument();
    expect(screen.getByText("INV-2026-000001")).toBeInTheDocument();
    expect(screen.getByText("$190.00")).toBeInTheDocument();
    expect(screen.getByText(new Date("2026-09-30T00:00:00").toLocaleDateString())).toBeInTheDocument();
  });

  it("sends the invoice and closes with a success toast", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<SendInvoiceModal isOpen onClose={onClose} invoice={invoice} />);

    await user.click(screen.getByRole("button", { name: /^send invoice$/i }));

    await waitFor(() => expect(sendMock).toHaveBeenCalledWith("invoice-1"));
    expect(success).toHaveBeenCalledWith("Invoice sent successfully.");
    expect(onClose).toHaveBeenCalled();
  });

  it("shows a user-friendly error and still closes so the user can retry", async () => {
    sendMock.mockRejectedValue(new Error("Could not send the invoice email. Please try again."));
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<SendInvoiceModal isOpen onClose={onClose} invoice={invoice} />);

    await user.click(screen.getByRole("button", { name: /^send invoice$/i }));

    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith("Could not send invoice", "Could not send the invoice email. Please try again.");
    });
    expect(onClose).toHaveBeenCalled();
    expect(success).not.toHaveBeenCalled();
  });

  it("cancels without sending", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<SendInvoiceModal isOpen onClose={onClose} invoice={invoice} />);

    await user.click(screen.getByRole("button", { name: /^cancel$/i }));
    expect(onClose).toHaveBeenCalled();
    expect(sendMock).not.toHaveBeenCalled();
  });
});
