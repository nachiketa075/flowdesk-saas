import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PurchaseOrderDetailPage } from "./PurchaseOrderDetailPage";

const usePurchaseOrderMock = vi.fn();
const markOrderedMock = vi.fn();
const cancelMock = vi.fn();
const hasPermissionMock = vi.fn();
const downloadPdfMock = vi.fn();

vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ hasPermission: hasPermissionMock }) }));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }) }));
vi.mock("@/features/purchaseOrders/hooks", () => ({
  usePurchaseOrder: (...args: unknown[]) => usePurchaseOrderMock(...args),
  useMarkPurchaseOrderOrdered: () => ({ mutateAsync: markOrderedMock, isPending: false }),
  useCancelPurchaseOrder: () => ({ mutateAsync: cancelMock, isPending: false }),
}));
vi.mock("@/features/purchaseOrders/PurchaseOrderFormModal", () => ({ PurchaseOrderFormModal: () => null }));
vi.mock("@/features/purchaseOrders/ReceiveGoodsModal", () => ({ ReceiveGoodsModal: () => null }));
vi.mock("@/api/purchaseOrders", () => ({ downloadPurchaseOrderPdf: (...args: unknown[]) => downloadPdfMock(...args) }));

function makePO(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "po-1",
    purchase_order_number: "PO-2026-000001",
    supplier_id: "supplier-1",
    supplier_name: "Acme Supplies",
    status: "DRAFT",
    order_date: "2026-09-01",
    expected_delivery_date: "2026-09-10",
    subtotal: "400.00",
    discount: "0.00",
    tax: "0.00",
    total: "400.00",
    currency: "USD",
    notes: null,
    items: [
      { id: "item-1", product_id: "product-1", product_name: "Widget", sku: "SKU-1", quantity_ordered: 10, quantity_received: 0, unit_cost: "40.00", line_total: "400.00" },
    ],
    created_at: "2026-09-01T10:00:00Z",
    updated_at: "2026-09-01T10:00:00Z",
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/purchase-orders/po-1"]}>
      <Routes>
        <Route path="/purchase-orders/:purchaseOrderId" element={<PurchaseOrderDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("PurchaseOrderDetailPage", () => {
  beforeEach(() => {
    usePurchaseOrderMock.mockReset();
    markOrderedMock.mockReset();
    cancelMock.mockReset();
    hasPermissionMock.mockReset();
    downloadPdfMock.mockReset();
    hasPermissionMock.mockReturnValue(true);
    downloadPdfMock.mockResolvedValue(undefined);
  });

  it("renders PO details and line items", () => {
    usePurchaseOrderMock.mockReturnValue({ data: makePO(), isLoading: false, isError: false });
    renderPage();

    expect(screen.getByText("PO-2026-000001")).toBeInTheDocument();
    expect(screen.getByText("Acme Supplies")).toBeInTheDocument();
    expect(screen.getByText("Widget")).toBeInTheDocument();
    expect(screen.getByText("DRAFT")).toBeInTheDocument();
  });

  it("shows a loading skeleton while fetching", () => {
    usePurchaseOrderMock.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    const { container } = renderPage();
    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("shows an error state with retry", async () => {
    const refetch = vi.fn();
    usePurchaseOrderMock.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: new Error("boom"), refetch });
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByText(/could not load purchase order/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(refetch).toHaveBeenCalled();
  });

  it("shows Edit and Mark as ordered for a DRAFT purchase order, but no Receive/Cancel-only actions mismatched", () => {
    usePurchaseOrderMock.mockReturnValue({ data: makePO({ status: "DRAFT" }), isLoading: false, isError: false });
    renderPage();

    expect(screen.getByRole("button", { name: /^edit$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /mark as ordered/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^cancel$/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /receive goods/i })).not.toBeInTheDocument();
  });

  it("shows only Receive goods and Cancel for an ORDERED purchase order", () => {
    usePurchaseOrderMock.mockReturnValue({ data: makePO({ status: "ORDERED" }), isLoading: false, isError: false });
    renderPage();

    expect(screen.getByRole("button", { name: /receive goods/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^cancel$/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /mark as ordered/i })).not.toBeInTheDocument();
  });

  it("shows only Receive goods (no Cancel) for a PARTIALLY_RECEIVED purchase order", () => {
    usePurchaseOrderMock.mockReturnValue({
      data: makePO({
        status: "PARTIALLY_RECEIVED",
        items: [{ id: "item-1", product_id: "product-1", product_name: "Widget", sku: "SKU-1", quantity_ordered: 10, quantity_received: 4, unit_cost: "40.00", line_total: "400.00" }],
      }),
      isLoading: false,
      isError: false,
    });
    renderPage();

    expect(screen.getByRole("button", { name: /receive goods/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^cancel$/i })).not.toBeInTheDocument();
    expect(screen.getByText("(partial)")).toBeInTheDocument();
  });

  it("shows no actions for a RECEIVED (terminal) purchase order", () => {
    usePurchaseOrderMock.mockReturnValue({ data: makePO({ status: "RECEIVED" }), isLoading: false, isError: false });
    renderPage();

    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /mark as ordered/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /receive goods/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^cancel$/i })).not.toBeInTheDocument();
  });

  it("shows no actions for a CANCELLED (terminal) purchase order", () => {
    usePurchaseOrderMock.mockReturnValue({ data: makePO({ status: "CANCELLED" }), isLoading: false, isError: false });
    renderPage();

    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^cancel$/i })).not.toBeInTheDocument();
  });

  it("hides all mutating actions when the user lacks permission", () => {
    hasPermissionMock.mockReturnValue(false);
    usePurchaseOrderMock.mockReturnValue({ data: makePO({ status: "DRAFT" }), isLoading: false, isError: false });
    renderPage();

    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /mark as ordered/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^cancel$/i })).not.toBeInTheDocument();
  });

  it("marks a draft PO as ordered after confirmation", async () => {
    markOrderedMock.mockResolvedValue(makePO({ status: "ORDERED" }));
    usePurchaseOrderMock.mockReturnValue({ data: makePO({ status: "DRAFT" }), isLoading: false, isError: false });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /mark as ordered/i }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /mark as ordered/i }));

    expect(markOrderedMock).toHaveBeenCalledWith("po-1");
  });

  it("cancels a purchase order after confirmation", async () => {
    cancelMock.mockResolvedValue(makePO({ status: "CANCELLED" }));
    usePurchaseOrderMock.mockReturnValue({ data: makePO({ status: "ORDERED" }), isLoading: false, isError: false });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /^cancel$/i }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /cancel purchase order/i }));

    expect(cancelMock).toHaveBeenCalledWith("po-1");
  });

  it("downloads the PDF when the button is clicked", async () => {
    usePurchaseOrderMock.mockReturnValue({ data: makePO(), isLoading: false, isError: false });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /download pdf/i }));
    await waitFor(() => {
      expect(downloadPdfMock).toHaveBeenCalledWith("po-1", "PO-2026-000001");
    });
  });
});
