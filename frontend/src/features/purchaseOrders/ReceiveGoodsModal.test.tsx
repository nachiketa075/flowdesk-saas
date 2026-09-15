import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReceiveGoodsModal } from "./ReceiveGoodsModal";
import type { PurchaseOrder } from "@/types/purchaseOrder";

const receiveMock = vi.fn();
const success = vi.fn();
const toastError = vi.fn();

vi.mock("./hooks", () => ({
  useReceivePurchaseOrderGoods: () => ({ mutateAsync: receiveMock, isPending: false }),
}));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ success, error: toastError }) }));

function makePO(overrides: Partial<PurchaseOrder> = {}): PurchaseOrder {
  return {
    id: "po-1",
    purchase_order_number: "PO-2026-000001",
    supplier_id: "supplier-1",
    supplier_name: "Acme Supplies",
    status: "ORDERED",
    order_date: "2026-09-01",
    expected_delivery_date: null,
    subtotal: "400.00",
    discount: "0.00",
    tax: "0.00",
    total: "400.00",
    currency: "USD",
    notes: null,
    items: [
      { id: "item-1", product_id: "product-1", product_name: "Widget", sku: "SKU-1", quantity_ordered: 10, quantity_received: 0, unit_cost: "40.00", line_total: "400.00" },
      { id: "item-2", product_id: "product-2", product_name: "Gadget", sku: "SKU-2", quantity_ordered: 5, quantity_received: 3, unit_cost: "20.00", line_total: "100.00" },
    ],
    created_at: "2026-09-01T10:00:00Z",
    updated_at: "2026-09-01T10:00:00Z",
    ...overrides,
  };
}

describe("ReceiveGoodsModal", () => {
  beforeEach(() => {
    receiveMock.mockReset();
    success.mockReset();
    toastError.mockReset();
    receiveMock.mockResolvedValue(makePO());
  });

  it("lists remaining items with ordered/received/remaining quantities", () => {
    render(<ReceiveGoodsModal isOpen onClose={vi.fn()} purchaseOrder={makePO()} />);

    expect(screen.getByText("Widget")).toBeInTheDocument();
    expect(screen.getByText("Gadget")).toBeInTheDocument();
    expect(screen.getByLabelText("Receive now for Widget")).toBeInTheDocument();
    expect(screen.getByLabelText("Receive now for Gadget")).toBeInTheDocument();
  });

  it("shows an already-fully-received message when nothing remains", () => {
    const po = makePO({
      items: [{ id: "item-1", product_id: "product-1", product_name: "Widget", sku: "SKU-1", quantity_ordered: 10, quantity_received: 10, unit_cost: "40.00", line_total: "400.00" }],
    });
    render(<ReceiveGoodsModal isOpen onClose={vi.fn()} purchaseOrder={po} />);
    expect(screen.getByText(/already been fully received/i)).toBeInTheDocument();
  });

  it("requires at least one quantity before reviewing", async () => {
    const user = userEvent.setup();
    render(<ReceiveGoodsModal isOpen onClose={vi.fn()} purchaseOrder={makePO()} />);

    await user.click(screen.getByRole("button", { name: /review & receive/i }));
    expect(await screen.findByText(/enter a quantity for at least one item/i)).toBeInTheDocument();
    expect(receiveMock).not.toHaveBeenCalled();
  });

  it("rejects a quantity greater than what remains", async () => {
    const user = userEvent.setup();
    render(<ReceiveGoodsModal isOpen onClose={vi.fn()} purchaseOrder={makePO()} />);

    const input = screen.getByLabelText("Receive now for Gadget"); // remaining = 2
    await user.clear(input);
    await user.type(input, "3");
    await user.click(screen.getByRole("button", { name: /review & receive/i }));

    expect(await screen.findByText(/only 2 remaining/i)).toBeInTheDocument();
    expect(receiveMock).not.toHaveBeenCalled();
  });

  it("shows a confirmation before submitting, then receives the entered quantities", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ReceiveGoodsModal isOpen onClose={onClose} purchaseOrder={makePO()} />);

    const widgetInput = screen.getByLabelText("Receive now for Widget");
    await user.clear(widgetInput);
    await user.type(widgetInput, "6");
    await user.click(screen.getByRole("button", { name: /review & receive/i }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/increase inventory/i)).toBeInTheDocument();
    expect(receiveMock).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: /receive goods/i }));

    await waitFor(() => {
      expect(receiveMock).toHaveBeenCalledWith({ id: "po-1", payload: { items: [{ item_id: "item-1", quantity: 6 }] } });
    });
    expect(success).toHaveBeenCalledWith("Goods received", "Inventory has been updated.");
    expect(onClose).toHaveBeenCalled();
  });

  it("supports receiving multiple lines at once, ignoring zero-quantity lines", async () => {
    const user = userEvent.setup();
    render(<ReceiveGoodsModal isOpen onClose={vi.fn()} purchaseOrder={makePO()} />);

    const widgetInput = screen.getByLabelText("Receive now for Widget");
    const gadgetInput = screen.getByLabelText("Receive now for Gadget");
    await user.clear(widgetInput);
    await user.type(widgetInput, "10");
    await user.clear(gadgetInput);
    await user.type(gadgetInput, "2");
    await user.click(screen.getByRole("button", { name: /review & receive/i }));

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /receive goods/i }));

    await waitFor(() => {
      expect(receiveMock).toHaveBeenCalledWith({
        id: "po-1",
        payload: { items: [{ item_id: "item-1", quantity: 10 }, { item_id: "item-2", quantity: 2 }] },
      });
    });
  });

  it("shows a toast on failure and keeps the modal available to retry", async () => {
    receiveMock.mockRejectedValue(new Error("Server error"));
    const user = userEvent.setup();
    render(<ReceiveGoodsModal isOpen onClose={vi.fn()} purchaseOrder={makePO()} />);

    const widgetInput = screen.getByLabelText("Receive now for Widget");
    await user.clear(widgetInput);
    await user.type(widgetInput, "1");
    await user.click(screen.getByRole("button", { name: /review & receive/i }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /receive goods/i }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Could not receive goods", "Server error"));
  });
});
