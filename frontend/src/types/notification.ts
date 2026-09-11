export type NotificationType =
  | "LOW_STOCK"
  | "NEW_ORDER"
  | "PAYMENT_RECEIVED"
  | "PAYMENT_OVERDUE"
  | "NEW_CUSTOMER"
  | "SYSTEM";

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  is_read: boolean;
  read_at: string | null;
  entity_type: string | null;
  entity_id: string | null;
  created_at: string;
}
