import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ProductFormModal } from "./ProductFormModal";

const createMutateAsync = vi.fn();
const updateMutateAsync = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock("@/context/ToastContext", () => ({
  useToast: () => ({ success: toastSuccess, error: toastError, info: vi.fn() }),
}));
vi.mock("@/features/categories/hooks", () => ({
  useCategories: () => ({ data: { items: [{ id: "cat-1", name: "Rings" }] } }),
}));
vi.mock("@/features/suppliers/hooks", () => ({
  useAllSuppliers: () => ({ data: { items: [{ id: "sup-1", name: "Acme" }] } }),
}));
vi.mock("./hooks", () => ({
  useCreateProduct: () => ({ mutateAsync: createMutateAsync, isPending: false }),
  useUpdateProduct: () => ({ mutateAsync: updateMutateAsync, isPending: false }),
}));
vi.mock("./importHooks", () => ({
  useSpreadsheetPreview: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false, error: null }),
  useReceiptPreview: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false, error: null }),
  useConfirmImport: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false }),
}));

describe("ProductFormModal", () => {
  beforeEach(() => {
    createMutateAsync.mockReset().mockResolvedValue({ id: "new-product" });
    updateMutateAsync.mockReset().mockResolvedValue({ id: "existing" });
    toastSuccess.mockReset();
    toastError.mockReset();
  });

  it("renders the manual product form with New product title", () => {
    render(<ProductFormModal isOpen onClose={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "New product" })).toBeInTheDocument();
    expect(screen.getByLabelText("SKU")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create product" })).toBeInTheDocument();
  });

  it("still creates a product manually, unaffected by the import feature", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ProductFormModal isOpen onClose={onClose} />);

    await user.type(screen.getByLabelText("SKU"), "SKU-1");
    await user.type(screen.getByLabelText("Name"), "Test Product");
    await user.clear(screen.getByLabelText("Cost price"));
    await user.type(screen.getByLabelText("Cost price"), "1");
    await user.clear(screen.getByLabelText("Selling price"));
    await user.type(screen.getByLabelText("Selling price"), "2");
    await user.click(screen.getByRole("button", { name: "Create product" }));

    expect(createMutateAsync).toHaveBeenCalledWith(expect.objectContaining({ sku: "SKU-1", name: "Test Product" }));
    expect(toastSuccess).toHaveBeenCalledWith("Product created");
    expect(onClose).toHaveBeenCalled();
  });

  it("shows the import section only when creating (not editing)", () => {
    const { rerender } = render(<ProductFormModal isOpen onClose={vi.fn()} />);
    expect(screen.getByText("Import instead?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Import from Excel\/CSV/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Import from receipt/ })).toBeInTheDocument();

    rerender(
      <ProductFormModal
        isOpen
        onClose={vi.fn()}
        product={{
          id: "p1", sku: "S", name: "N", description: null, category_id: null, category_name: null,
          supplier_id: null, supplier_name: null, cost_price: "1", selling_price: "2", current_stock: 1,
          minimum_stock: 0, unit: "unit", status: "ACTIVE", is_low_stock: false, created_at: "", updated_at: "",
        }}
      />,
    );
    expect(screen.queryByText("Import instead?")).not.toBeInTheDocument();
  });

  it(
    "opens the spreadsheet import flow from the Excel/CSV card",
    async () => {
      const user = userEvent.setup();
      render(<ProductFormModal isOpen onClose={vi.fn()} />);
      await user.click(screen.getByRole("button", { name: /Import from Excel\/CSV/ }));
      expect(
        await screen.findByRole("heading", { name: "Import from Excel/CSV" }, { timeout: 10000 }),
      ).toBeInTheDocument();
      expect(screen.getByText(/Choose a spreadsheet to import/)).toBeInTheDocument();
    },
    15000,
  );

  it(
    "opens the receipt import flow from the receipt card",
    async () => {
      const user = userEvent.setup();
      render(<ProductFormModal isOpen onClose={vi.fn()} />);
      await user.click(screen.getByRole("button", { name: /Import from receipt/ }));
      expect(
        await screen.findByRole("heading", { name: "Import from receipt" }, { timeout: 10000 }),
      ).toBeInTheDocument();
      expect(screen.getByText(/Choose a photo of a receipt or note/)).toBeInTheDocument();
    },
    15000,
  );

  it("closes on Cancel without submitting", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ProductFormModal isOpen onClose={onClose} />);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
    expect(createMutateAsync).not.toHaveBeenCalled();
  });
});
