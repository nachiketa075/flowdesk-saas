export interface Customer {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerFinancialSummary {
  total_paid: string;
  outstanding_balance: string;
  total_orders: number;
  currency: string;
}

export interface CustomerStatementBusiness {
  name: string;
  legal_name: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postal_code: string | null;
  tax_id: string | null;
}

export interface CustomerStatementCustomer {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
}

export interface CustomerStatementSummary {
  total_invoiced: string;
  total_paid: string;
  outstanding_balance: string;
  currency: string;
}

export type CustomerStatementRowType = "INVOICE_ISSUED" | "PAYMENT_RECEIVED" | "PAYMENT_REFUNDED";

export interface CustomerStatementRow {
  date: string;
  type: CustomerStatementRowType;
  reference: string;
  description: string;
  debit: string;
  credit: string;
  balance: string;
  invoice_id: string | null;
  order_id: string | null;
}

export interface CustomerStatement {
  business: CustomerStatementBusiness;
  customer: CustomerStatementCustomer;
  summary: CustomerStatementSummary;
  generated_at: string;
  rows: CustomerStatementRow[];
}

export interface CustomerPayload {
  name: string;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  notes?: string | null;
}
