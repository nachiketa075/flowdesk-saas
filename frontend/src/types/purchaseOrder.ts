export type PurchaseOrderStatus = "DRAFT" | "ORDERED" | "PARTIALLY_RECEIVED" | "RECEIVED" | "CANCELLED";

export interface PurchaseOrderItem {
  id: string;
  product_id: string | null;
  product_name: string;
  sku: string;
  quantity_ordered: number;
  quantity_received: number;
  unit_cost: string;
  line_total: string;
}

export interface PurchaseOrder {
  id: string;
  purchase_order_number: string;
  supplier_id: string;
  supplier_name: string;
  status: PurchaseOrderStatus;
  order_date: string;
  expected_delivery_date: string | null;
  subtotal: string;
  discount: string;
  tax: string;
  total: string;
  currency: string;
  notes: string | null;
  items: PurchaseOrderItem[];
  created_at: string;
  updated_at: string;
}

export interface PurchaseOrderSummary {
  id: string;
  purchase_order_number: string;
  supplier_id: string;
  supplier_name: string;
  status: PurchaseOrderStatus;
  order_date: string;
  expected_delivery_date: string | null;
  total: string;
  currency: string;
  created_at: string;
}

export interface PurchaseOrderItemPayload {
  product_id: string;
  quantity_ordered: number;
  unit_cost?: string | null;
}

export interface PurchaseOrderPayload {
  supplier_id: string;
  items: PurchaseOrderItemPayload[];
  order_date?: string | null;
  expected_delivery_date?: string | null;
  discount?: string;
  tax?: string;
  notes?: string | null;
}

export interface ReceiveGoodsLine {
  item_id: string;
  quantity: number;
}

export interface ReceiveGoodsPayload {
  items: ReceiveGoodsLine[];
}
