import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PurchaseOrderFormModal } from "./PurchaseOrderFormModal";

const createMock = vi.fn();
const updateMock = vi.fn();
const success = vi.fn();
const toastError = vi.fn();

vi.mock("./hooks", () => ({
  useCreatePurchaseOrder: () => ({ mutateAsync: createMock, isPending: false }),
  useUpdatePurchaseOrder: () => ({ mutateAsync: updateMock, isPending: false }),
}));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ success, error: toastError }) }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: { business_currency: "USD" } }) }));
vi.mock("@/features/suppliers/hooks", () => ({
  useAllSuppliers: () => ({ data: { items: [{ id: "supplier-1", name: "Acme Supplies" }] } }),
}));
vi.mock("@/features/products/hooks", () => ({
  useProducts: () => ({
    data: { items: [{ id: "product-1", name: "Widget", unit: "pcs", current_stock: 10, cost_price: "40.00" }] },
  }),
}));

describe("PurchaseOrderFormModal", () => {
  beforeEach(() => {
    createMock.mockReset();
    updateMock.mockReset();
    success.mockReset();
    toastError.mockReset();
    createMock.mockResolvedValue({ id: "po-2" });
    updateMock.mockResolvedValue({ id: "po-1" });
  });

  it("creates a purchase order with the selected supplier and item", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<PurchaseOrderFormModal isOpen onClose={onClose} />);

    await user.selectOptions(screen.getByLabelText("Supplier"), "supplier-1");
    await user.selectOptions(screen.getByLabelText("Product"), "product-1");
    await user.click(screen.getByRole("button", { name: /create purchase order/i }));

    await waitFor(() => expect(createMock).toHaveBeenCalled());
    const payload = createMock.mock.calls[0][0];
    expect(payload.supplier_id).toBe("supplier-1");
    expect(payload.items).toEqual([
      expect.objectContaining({ product_id: "product-1", quantity_ordered: 1, unit_cost: "40" }),
    ]);
    expect(success).toHaveBeenCalledWith("Purchase order created");
    expect(onClose).toHaveBeenCalled();
  });

  it("auto-fills the unit cost from the selected product's cost price", async () => {
    const user = userEvent.setup();
    render(<PurchaseOrderFormModal isOpen onClose={vi.fn()} />);

    await user.selectOptions(screen.getByLabelText("Product"), "product-1");
    expect(screen.getByLabelText("Unit cost")).toHaveValue(40);
  });

  it("supports adding and removing line items", async () => {
    const user = userEvent.setup();
    render(<PurchaseOrderFormModal isOpen onClose={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /add item/i }));
    expect(screen.getAllByLabelText("Remove item")).toHaveLength(2);

    await user.click(screen.getAllByLabelText("Remove item")[1]);
    expect(screen.getAllByLabelText("Remove item")).toHaveLength(1);
  });

  it("requires at least one item to remain", () => {
    render(<PurchaseOrderFormModal isOpen onClose={vi.fn()} />);
    expect(screen.getByLabelText("Remove item")).toBeDisabled();
  });

  it("prefills values for an existing purchase order and submits an update", async () => {
    const purchaseOrder = {
      id: "po-1",
      purchase_order_number: "PO-2026-000001",
      supplier_id: "supplier-1",
      supplier_name: "Acme Supplies",
      status: "DRAFT" as const,
      order_date: "2026-09-01",
      expected_delivery_date: "2026-09-10",
      subtotal: "400.00",
      discount: "0.00",
      tax: "0.00",
      total: "400.00",
      currency: "USD",
      notes: "Please expedite",
      items: [
        { id: "item-1", product_id: "product-1", product_name: "Widget", sku: "SKU-1", quantity_ordered: 10, quantity_received: 0, unit_cost: "40.00", line_total: "400.00" },
      ],
      created_at: "2026-09-01T10:00:00Z",
      updated_at: "2026-09-01T10:00:00Z",
    };
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<PurchaseOrderFormModal isOpen onClose={onClose} purchaseOrder={purchaseOrder} />);

    expect(screen.getByDisplayValue("Please expedite")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => expect(updateMock).toHaveBeenCalled());
    expect(updateMock.mock.calls[0][0].id).toBe("po-1");
    expect(success).toHaveBeenCalledWith("Purchase order updated");
    expect(onClose).toHaveBeenCalled();
  });

  it("shows a toast and keeps the modal open when the request fails", async () => {
    createMock.mockRejectedValue(new Error("Server error"));
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<PurchaseOrderFormModal isOpen onClose={onClose} />);

    await user.selectOptions(screen.getByLabelText("Supplier"), "supplier-1");
    await user.selectOptions(screen.getByLabelText("Product"), "product-1");
    await user.click(screen.getByRole("button", { name: /create purchase order/i }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Could not create purchase order", "Server error"));
    expect(onClose).not.toHaveBeenCalled();
  });
});
