export type PaymentMethod = "CASH" | "CARD" | "BANK_TRANSFER" | "CHEQUE" | "ONLINE" | "OTHER";
export type PaymentRecordStatus = "PENDING" | "COMPLETED" | "FAILED" | "REFUNDED";

export interface Payment {
  id: string;
  invoice_id: string | null;
  order_id: string;
  order_number: string;
  customer_id: string;
  customer_name: string;
  amount: string;
  method: PaymentMethod;
  status: PaymentRecordStatus;
  reference_number: string | null;
  paid_at: string;
  created_at: string;
}

export interface PaymentPayload {
  order_id: string;
  amount: string;
  method: PaymentMethod;
  status?: PaymentRecordStatus;
  reference_number?: string | null;
}

export interface PaymentUpdatePayload {
  status?: PaymentRecordStatus;
  reference_number?: string | null;
}
