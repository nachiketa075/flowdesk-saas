import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { QuotationFormModal } from "./QuotationFormModal";

const createMock = vi.fn();
const updateMock = vi.fn();
const success = vi.fn();
const toastError = vi.fn();

vi.mock("./hooks", () => ({
  useCreateQuotation: () => ({ mutateAsync: createMock, isPending: false }),
  useUpdateQuotation: () => ({ mutateAsync: updateMock, isPending: false }),
}));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ success, error: toastError }) }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: { business_currency: "USD" } }) }));
vi.mock("@/features/customers/hooks", () => ({
  useAllCustomers: () => ({ data: { items: [{ id: "customer-1", name: "Acme Retail" }] } }),
}));
vi.mock("@/features/products/hooks", () => ({
  useProducts: () => ({
    data: { items: [{ id: "product-1", name: "Widget", unit: "pcs", current_stock: 10, selling_price: "250.00" }] },
  }),
}));

const quotation = {
  id: "quotation-1",
  quotation_number: "QUO-2026-000001",
  customer_id: "customer-1",
  customer_name: "Acme Retail",
  status: "DRAFT" as const,
  issue_date: "2026-09-01",
  valid_until: "2026-09-15",
  subtotal: "250.00",
  discount: "0.00",
  tax: "0.00",
  total: "250.00",
  currency: "USD",
  notes: "Please review",
  converted_order_id: null,
  items: [
    { id: "item-1", product_id: "product-1", product_name: "Widget", sku: "SKU-1", quantity: 1, unit_price: "250.00", discount: "0.00", tax: "0.00", line_total: "250.00" },
  ],
  created_at: "2026-09-01T10:00:00Z",
  updated_at: "2026-09-01T10:00:00Z",
};

describe("QuotationFormModal", () => {
  beforeEach(() => {
    createMock.mockReset();
    updateMock.mockReset();
    success.mockReset();
    toastError.mockReset();
    createMock.mockResolvedValue({ id: "quotation-2" });
    updateMock.mockResolvedValue({ id: "quotation-1" });
  });

  it("creates a quotation with the selected customer and item", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<QuotationFormModal isOpen onClose={onClose} />);

    await user.selectOptions(screen.getByLabelText("Customer"), "customer-1");
    await user.selectOptions(screen.getByLabelText("Product"), "product-1");
    await user.click(screen.getByRole("button", { name: /create quotation/i }));

    await waitFor(() => expect(createMock).toHaveBeenCalled());
    const payload = createMock.mock.calls[0][0];
    expect(payload.customer_id).toBe("customer-1");
    expect(payload.items).toEqual([
      expect.objectContaining({ product_id: "product-1", quantity: 1, unit_price: "250" }),
    ]);
    expect(success).toHaveBeenCalledWith("Quotation created");
    expect(onClose).toHaveBeenCalled();
  });

  it("auto-fills the unit price from the selected product", async () => {
    const user = userEvent.setup();
    render(<QuotationFormModal isOpen onClose={vi.fn()} />);

    await user.selectOptions(screen.getByLabelText("Product"), "product-1");
    expect(screen.getByLabelText("Unit price")).toHaveValue(250);
  });

  it("supports adding and removing line items", async () => {
    const user = userEvent.setup();
    render(<QuotationFormModal isOpen onClose={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /add item/i }));
    expect(screen.getAllByLabelText("Remove item")).toHaveLength(2);

    await user.click(screen.getAllByLabelText("Remove item")[1]);
    expect(screen.getAllByLabelText("Remove item")).toHaveLength(1);
  });

  it("requires at least one item to remain", () => {
    render(<QuotationFormModal isOpen onClose={vi.fn()} />);
    expect(screen.getByLabelText("Remove item")).toBeDisabled();
  });

  it("prefills values for an existing draft quotation and submits an update", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<QuotationFormModal isOpen onClose={onClose} quotation={quotation} />);

    expect(screen.getByDisplayValue("Please review")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => expect(updateMock).toHaveBeenCalled());
    expect(updateMock.mock.calls[0][0].id).toBe("quotation-1");
    expect(success).toHaveBeenCalledWith("Quotation updated");
    expect(onClose).toHaveBeenCalled();
  });

  it("shows a toast and keeps the modal open when the request fails", async () => {
    createMock.mockRejectedValue(new Error("Server error"));
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<QuotationFormModal isOpen onClose={onClose} />);

    await user.selectOptions(screen.getByLabelText("Customer"), "customer-1");
    await user.selectOptions(screen.getByLabelText("Product"), "product-1");
    await user.click(screen.getByRole("button", { name: /create quotation/i }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Could not create quotation", "Server error"));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("validates that valid_until is not before issue_date", async () => {
    const user = userEvent.setup();
    render(<QuotationFormModal isOpen onClose={vi.fn()} />);

    const validUntil = screen.getByLabelText("Valid until") as HTMLInputElement;
    await user.clear(validUntil);
    await user.type(validUntil, "2020-01-01");
    await user.selectOptions(screen.getByLabelText("Customer"), "customer-1");
    await user.selectOptions(screen.getByLabelText("Product"), "product-1");
    await user.click(screen.getByRole("button", { name: /create quotation/i }));

    expect(await screen.findByText(/valid until must be on or after/i)).toBeInTheDocument();
    expect(createMock).not.toHaveBeenCalled();
  });
});
