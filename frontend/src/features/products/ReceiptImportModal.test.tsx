import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReceiptImportModal } from "./ReceiptImportModal";
import type { ImportRow, ReceiptPreview } from "@/types/productImport";

const receiptMutate = vi.fn();
const confirmMutate = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock("@/context/ToastContext", () => ({
  useToast: () => ({ success: toastSuccess, error: toastError, info: vi.fn() }),
}));

let receiptState: { isPending: boolean; isError: boolean; error: unknown } = { isPending: false, isError: false, error: null };

vi.mock("./importHooks", () => ({
  useSpreadsheetPreview: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false, error: null }),
  useReceiptPreview: () => ({ mutate: receiptMutate, reset: vi.fn(), ...receiptState }),
  useConfirmImport: () => ({ mutate: confirmMutate, reset: vi.fn(), isPending: false }),
}));

const confidentRow: ImportRow = {
  row_number: 1, sku: null, name: "Gold Ring", description: null, category_id: null, category_name: null,
  supplier_id: null, supplier_name: null, cost_price: null, selling_price: "8500", current_stock: 2,
  minimum_stock: 0, unit: "unit", status: null, row_status: "ready", errors: [], is_duplicate: false,
  existing_product_id: null, action: "create", confidence: { name: 95, current_stock: 91, selling_price: 93 },
};
const uncertainRow: ImportRow = {
  ...confidentRow, row_number: 2, name: "Silver Chain", selling_price: "1200",
  row_status: "needs_attention", errors: ["Product name needs review"], action: "skip",
  confidence: { name: 42, current_stock: 88, selling_price: 55 },
};

const fakeReceipt: ReceiptPreview = { rows: [confidentRow, uncertainRow], warnings: [] };

async function uploadImage() {
  const file = new File(["fake-bytes"], "receipt.jpg", { type: "image/jpeg" });
  const user = userEvent.setup();
  await user.upload(screen.getByLabelText("Choose receipt image"), file);
  return user;
}

describe("ReceiptImportModal", () => {
  beforeEach(() => {
    receiptMutate.mockReset();
    confirmMutate.mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();
    receiptState = { isPending: false, isError: false, error: null };
    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => "blob:mock");
    } else {
      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock");
    }
  });

  it("renders the image picker when opened", () => {
    render(<ReceiptImportModal isOpen onClose={vi.fn()} onImported={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Import from receipt" })).toBeInTheDocument();
    expect(screen.getByText(/Choose a photo of a receipt or note/)).toBeInTheDocument();
  });

  it("shows extracted products with per-field confidence, flagging the low-confidence one for review", async () => {
    receiptMutate.mockImplementation((_file, { onSuccess }) => onSuccess(fakeReceipt));
    render(<ReceiptImportModal isOpen onClose={vi.fn()} onImported={vi.fn()} />);
    await uploadImage();

    expect(await screen.findByDisplayValue("Gold Ring")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Silver Chain")).toBeInTheDocument();
    expect(screen.getByText("95%")).toBeInTheDocument();
    expect(screen.getByText("42% — review")).toBeInTheDocument();
    expect(screen.getByText("Product name needs review")).toBeInTheDocument();
  });

  it("never invents a SKU and blocks confirm until one is entered for a creatable row", async () => {
    receiptMutate.mockImplementation((_file, { onSuccess }) => onSuccess(fakeReceipt));
    render(<ReceiptImportModal isOpen onClose={vi.fn()} onImported={vi.fn()} />);
    await uploadImage();
    await screen.findByDisplayValue("Gold Ring");

    const skuInputs = screen.getAllByPlaceholderText("Enter a SKU");
    expect(skuInputs[0]).toHaveValue("");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Create 1 products/ }));
    expect(toastError).toHaveBeenCalledWith("SKU required", expect.any(String));
    expect(confirmMutate).not.toHaveBeenCalled();

    await user.type(skuInputs[0], "GOLD-RING-1");
    confirmMutate.mockImplementation((_rows, { onSuccess }) => onSuccess({ created: 1, updated: 0, skipped: 1, failed: 0, results: [] }));
    await user.click(screen.getByRole("button", { name: /Create 1 products/ }));
    expect(confirmMutate).toHaveBeenCalled();
    expect(await screen.findByText("Products imported successfully")).toBeInTheDocument();
  });

  it("lets the user remove a detected line item before confirming", async () => {
    receiptMutate.mockImplementation((_file, { onSuccess }) => onSuccess(fakeReceipt));
    render(<ReceiptImportModal isOpen onClose={vi.fn()} onImported={vi.fn()} />);
    await uploadImage();
    await screen.findByDisplayValue("Gold Ring");

    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: "Remove product" })[0]);
    expect(screen.queryByDisplayValue("Gold Ring")).not.toBeInTheDocument();
    expect(screen.getByDisplayValue("Silver Chain")).toBeInTheDocument();
  });

  it("shows a retry-able error state when the image cannot be read", () => {
    receiptState = { isPending: false, isError: true, error: new Error("bad image") };
    render(<ReceiptImportModal isOpen onClose={vi.fn()} onImported={vi.fn()} />);
    expect(screen.getByText("Could not read this receipt")).toBeInTheDocument();
  });

  it("cancels without creating anything", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ReceiptImportModal isOpen onClose={onClose} onImported={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
    expect(confirmMutate).not.toHaveBeenCalled();
  });
});
