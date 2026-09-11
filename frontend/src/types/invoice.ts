import type { Payment } from "./payment";

export type InvoiceStatus = "DRAFT" | "ISSUED" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" | "CANCELLED";

export interface InvoiceItem {
  id: string;
  product_id: string | null;
  item_name: string;
  description: string | null;
  quantity: number;
  unit_price: string;
  discount: string;
  tax: string;
  line_total: string;
}

export interface InvoiceSummary {
  id: string;
  invoice_number: string;
  order_id: string;
  order_number: string;
  customer_id: string;
  customer_name: string;
  status: InvoiceStatus;
  invoice_date: string;
  due_date: string;
  currency: string;
  total: string;
  amount_paid: string;
  balance_due: string;
  created_at: string;
}

export interface Invoice extends InvoiceSummary {
  subtotal: string;
  discount: string;
  tax: string;
  notes: string | null;
  issued_at: string | null;
  cancelled_at: string | null;
  created_by: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  customer_company: string | null;
  customer_address: string | null;
  customer_city: string | null;
  customer_state: string | null;
  customer_country: string | null;
  business_name: string;
  business_legal_name: string | null;
  business_email: string | null;
  business_phone: string | null;
  business_address: string | null;
  business_city: string | null;
  business_state: string | null;
  business_country: string | null;
  business_tax_id: string | null;
  items: InvoiceItem[];
  payments: Payment[];
  updated_at: string;
}

export interface InvoiceUpdatePayload {
  invoice_date?: string;
  due_date?: string;
  notes?: string | null;
}
