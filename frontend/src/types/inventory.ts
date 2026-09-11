export type InventoryTransactionType = "RECEIVED" | "SOLD" | "ADJUSTED" | "RETURNED";

export interface InventoryTransaction {
  id: string;
  product_id: string;
  product_name: string;
  product_sku: string;
  type: InventoryTransactionType;
  quantity: number;
  resulting_stock: number;
  reference_type: string | null;
  reference_id: string | null;
  note: string | null;
  created_at: string;
}

export interface InventoryAdjustmentPayload {
  product_id: string;
  type: InventoryTransactionType;
  quantity_delta: number;
  note?: string | null;
}
