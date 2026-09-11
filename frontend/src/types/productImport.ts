import type { ProductStatus } from "./product";

export type ImportRowStatus = "ready" | "needs_attention" | "duplicate";
export type ImportRowAction = "create" | "update" | "skip";

export interface ColumnMapping {
  source_column: string;
  mapped_field: string | null;
  confidence: number;
}

export interface ImportRow {
  row_number: number;
  sku: string | null;
  name: string | null;
  description: string | null;
  category_id: string | null;
  category_name: string | null;
  supplier_id: string | null;
  supplier_name: string | null;
  cost_price: string | null;
  selling_price: string | null;
  current_stock: number | null;
  minimum_stock: number | null;
  unit: string | null;
  status: ProductStatus | null;
  row_status: ImportRowStatus;
  errors: string[];
  is_duplicate: boolean;
  existing_product_id: string | null;
  action: ImportRowAction;
  confidence: Record<string, number> | null;
}

export interface SpreadsheetPreview {
  columns: string[];
  mapping: ColumnMapping[];
  summary: { total_rows: number; ready: number; needs_attention: number; duplicates: number };
  rows: ImportRow[];
}

export interface ReceiptPreview {
  rows: ImportRow[];
  warnings: string[];
}

export interface ImportRowResult {
  row_number: number;
  status: "created" | "updated" | "skipped" | "failed";
  product_id: string | null;
  error: string | null;
}

export interface ImportConfirmResult {
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  results: ImportRowResult[];
}
