import { apiClient } from "./client";
import type { ApiSuccess } from "@/types/api";
import type { ImportConfirmResult, ImportRow, ReceiptPreview, SpreadsheetPreview } from "@/types/productImport";

export async function previewSpreadsheetImport(file: File): Promise<SpreadsheetPreview> {
  const form = new FormData();
  form.append("file", file);
  const { data } = await apiClient.post<ApiSuccess<SpreadsheetPreview>>("/products/import/spreadsheet/preview", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data.data;
}

export async function previewReceiptImport(file: File): Promise<ReceiptPreview> {
  const form = new FormData();
  form.append("file", file);
  const { data } = await apiClient.post<ApiSuccess<ReceiptPreview>>("/products/import/receipt/preview", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data.data;
}

export async function confirmProductImport(rows: ImportRow[]): Promise<ImportConfirmResult> {
  const { data } = await apiClient.post<ApiSuccess<ImportConfirmResult>>("/products/import/confirm", { rows });
  return data.data;
}
