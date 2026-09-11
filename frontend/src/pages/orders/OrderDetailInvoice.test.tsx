import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { OrderDetailPage } from "./OrderDetailPage";

const useInvoicesMock = vi.fn();
const generateMock = vi.fn();
const hasPermissionMock = vi.fn();

vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ hasPermission: hasPermissionMock }) }));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }) }));
vi.mock("@/features/invoices/hooks", () => ({
  useInvoices: (...args: unknown[]) => useInvoicesMock(...args),
  useGenerateInvoice: () => ({ mutateAsync: generateMock, isPending: false }),
}));
vi.mock("@/features/orders/hooks", () => ({
  useOrder: () => ({
    data: {
      id: "order-1", order_number: "ORD-2026-000001", customer_id: "customer-1", customer_name: "Acme",
      status: "PENDING", payment_status: "PENDING", subtotal: "100.00", discount: "0.00", tax: "0.00",
      total: "100.00", amount_paid: "0.00", notes: null, created_at: "2026-09-01T10:00:00Z",
      updated_at: "2026-09-01T10:00:00Z", confirmed_at: null,
      items: [{ id: "item-1", product_id: "product-1", product_name: "Widget", sku: "SKU-1", quantity: 1, unit_price: "100.00", discount: "0.00", tax: "0.00", line_total: "100.00" }],
    },
    isLoading: false,
  }),
  useConfirmOrder: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateOrderStatus: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/features/payments/hooks", () => ({ usePayments: () => ({ data: { items: [], meta: {} } }) }));
vi.mock("@/features/orders/OrderFormModal", () => ({ OrderFormModal: () => null }));
vi.mock("@/features/payments/RecordPaymentModal", () => ({ RecordPaymentModal: () => null }));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/orders/order-1"]}>
      <Routes>
        <Route path="/orders/:orderId" element={<OrderDetailPage />} />
        <Route path="/invoices/:invoiceId" element={<div>Invoice destination</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("OrderDetail invoice integration", () => {
  beforeEach(() => {
    useInvoicesMock.mockReset(); generateMock.mockReset(); hasPermissionMock.mockReset();
    useInvoicesMock.mockReturnValue({ data: { items: [], meta: {} } });
    hasPermissionMock.mockReturnValue(true);
    generateMock.mockResolvedValue({ id: "invoice-1", invoice_number: "INV-2026-000001", order_id: "order-1" });
  });

  it("generates a draft after confirmation and navigates to it", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: /generate invoice/i }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: /generate invoice/i }));

    expect(generateMock).toHaveBeenCalledWith("order-1");
    expect(await screen.findByText("Invoice destination")).toBeInTheDocument();
  });

  it("shows View invoice when the order is already invoiced", () => {
    useInvoicesMock.mockReturnValue({ data: { items: [{ id: "invoice-1" }], meta: {} } });
    renderPage();
    expect(screen.getByRole("button", { name: /view invoice/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /generate invoice/i })).not.toBeInTheDocument();
  });
});
