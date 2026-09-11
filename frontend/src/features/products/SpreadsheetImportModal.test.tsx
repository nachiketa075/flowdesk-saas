import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SpreadsheetImportModal } from "./SpreadsheetImportModal";
import type { ImportRow, SpreadsheetPreview } from "@/types/productImport";

const previewMutate = vi.fn();
const confirmMutate = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock("@/context/ToastContext", () => ({
  useToast: () => ({ success: toastSuccess, error: toastError, info: vi.fn() }),
}));

let previewState: { isPending: boolean; isError: boolean; error: unknown } = { isPending: false, isError: false, error: null };
let confirmState: { isPending: boolean } = { isPending: false };

vi.mock("./importHooks", () => ({
  useSpreadsheetPreview: () => ({ mutate: previewMutate, reset: vi.fn(), ...previewState }),
  useReceiptPreview: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false, error: null }),
  useConfirmImport: () => ({ mutate: confirmMutate, reset: vi.fn(), ...confirmState }),
}));

const readyRow: ImportRow = {
  row_number: 1, sku: "IMP-1", name: "Blue Widget", description: null, category_id: null, category_name: null,
  supplier_id: null, supplier_name: null, cost_price: "10.00", selling_price: "20.00", current_stock: 5,
  minimum_stock: 1, unit: "unit", status: "ACTIVE", row_status: "ready", errors: [], is_duplicate: false,
  existing_product_id: null, action: "create", confidence: null,
};
const duplicateRow: ImportRow = { ...readyRow, row_number: 2, sku: "DUP-1", row_status: "duplicate", is_duplicate: true, action: "skip", existing_product_id: "existing-1" };

const fakePreview: SpreadsheetPreview = {
  columns: ["Product Code", "Product Name"],
  mapping: [
    { source_column: "Product Code", mapped_field: "sku", confidence: 100 },
    { source_column: "Product Name", mapped_field: "name", confidence: 100 },
  ],
  summary: { total_rows: 2, ready: 1, needs_attention: 0, duplicates: 1 },
  rows: [readyRow, duplicateRow],
};

async function uploadFile() {
  const file = new File(["sku,name\nIMP-1,Blue Widget"], "products.csv", { type: "text/csv" });
  const user = userEvent.setup();
  await user.upload(screen.getByLabelText("Choose spreadsheet file"), file);
  return user;
}

describe("SpreadsheetImportModal", () => {
  beforeEach(() => {
    previewMutate.mockReset();
    confirmMutate.mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();
    previewState = { isPending: false, isError: false, error: null };
    confirmState = { isPending: false };
  });

  it("renders the file picker when opened", () => {
    render(<SpreadsheetImportModal isOpen onClose={vi.fn()} onImported={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Import from Excel/CSV" })).toBeInTheDocument();
    expect(screen.getByText(/Choose a spreadsheet to import/)).toBeInTheDocument();
  });

  it("shows the mapping and preview table after a file is parsed", async () => {
    previewMutate.mockImplementation((_file, { onSuccess }) => onSuccess(fakePreview));
    render(<SpreadsheetImportModal isOpen onClose={vi.fn()} onImported={vi.fn()} />);

    await uploadFile();

    expect(await screen.findByText("2 rows detected")).toBeInTheDocument();
    expect(screen.getByText(/Product Code/)).toBeInTheDocument();
    expect(screen.getByText(/sku/)).toBeInTheDocument();
    expect(screen.getByDisplayValue("IMP-1")).toBeInTheDocument();
    expect(screen.getByDisplayValue("DUP-1")).toBeInTheDocument();
  });

  it("defaults duplicate rows to skip and lets the user choose update instead", async () => {
    previewMutate.mockImplementation((_file, { onSuccess }) => onSuccess(fakePreview));
    render(<SpreadsheetImportModal isOpen onClose={vi.fn()} onImported={vi.fn()} />);
    await uploadFile();
    await screen.findByText("2 rows detected");

    const rows = screen.getAllByRole("row");
    const duplicateTableRow = rows.find((row) => within(row).queryByDisplayValue("DUP-1"));
    expect(duplicateTableRow).toBeTruthy();
    const select = within(duplicateTableRow!).getByRole("combobox");
    expect((select as HTMLSelectElement).value).toBe("skip");
    expect(within(duplicateTableRow!).getByText("Existing SKU")).toBeInTheDocument();

    const user = userEvent.setup();
    await user.selectOptions(select, "update");
    expect((select as HTMLSelectElement).value).toBe("update");
  });

  it("confirms the import and shows the success state", async () => {
    previewMutate.mockImplementation((_file, { onSuccess }) => onSuccess(fakePreview));
    confirmMutate.mockImplementation((_rows, { onSuccess }) => onSuccess({ created: 1, updated: 0, skipped: 1, failed: 0, results: [] }));
    const onImported = vi.fn();
    render(<SpreadsheetImportModal isOpen onClose={vi.fn()} onImported={onImported} />);
    await uploadFile();
    await screen.findByText("2 rows detected");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Import 1 products/ }));

    expect(await screen.findByText("Products imported successfully")).toBeInTheDocument();
    expect(toastSuccess).toHaveBeenCalledWith("Products imported successfully", expect.stringContaining("1 of 2"));
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(onImported).toHaveBeenCalled();
  });

  it("shows a retry-able error state when the file cannot be parsed", async () => {
    previewState = { isPending: false, isError: true, error: new Error("bad file") };
    render(<SpreadsheetImportModal isOpen onClose={vi.fn()} onImported={vi.fn()} />);
    expect(screen.getByText("Could not read this file")).toBeInTheDocument();
  });

  it("cancels without importing anything", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<SpreadsheetImportModal isOpen onClose={onClose} onImported={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
    expect(confirmMutate).not.toHaveBeenCalled();
  });
});
