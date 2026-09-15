export type QuotationStatus = "DRAFT" | "SENT" | "ACCEPTED" | "REJECTED" | "EXPIRED" | "CONVERTED";

export interface QuotationItem {
  id: string;
  product_id: string | null;
  product_name: string;
  sku: string;
  quantity: number;
  unit_price: string;
  discount: string;
  tax: string;
  line_total: string;
}

export interface Quotation {
  id: string;
  quotation_number: string;
  customer_id: string;
  customer_name: string;
  status: QuotationStatus;
  issue_date: string;
  valid_until: string;
  subtotal: string;
  discount: string;
  tax: string;
  total: string;
  currency: string;
  notes: string | null;
  converted_order_id: string | null;
  items: QuotationItem[];
  created_at: string;
  updated_at: string;
}

export interface QuotationSummary {
  id: string;
  quotation_number: string;
  customer_id: string;
  customer_name: string;
  status: QuotationStatus;
  issue_date: string;
  valid_until: string;
  total: string;
  currency: string;
  created_at: string;
}

export interface QuotationItemPayload {
  product_id: string;
  quantity: number;
  unit_price?: string | null;
  discount?: string;
  tax?: string;
}

export interface QuotationPayload {
  customer_id: string;
  items: QuotationItemPayload[];
  issue_date?: string | null;
  valid_until?: string | null;
  discount?: string;
  tax?: string;
  notes?: string | null;
}
