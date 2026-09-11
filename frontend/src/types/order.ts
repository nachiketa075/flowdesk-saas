export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PROCESSING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "REFUNDED";

export type OrderPaymentStatus = "PENDING" | "PARTIALLY_PAID" | "PAID" | "FAILED" | "REFUNDED";

export interface OrderItem {
  id: string;
  product_id: string;
  product_name: string;
  sku: string;
  quantity: number;
  unit_price: string;
  discount: string;
  tax: string;
  line_total: string;
}

export interface Order {
  id: string;
  order_number: string;
  customer_id: string;
  customer_name: string;
  status: OrderStatus;
  payment_status: OrderPaymentStatus;
  subtotal: string;
  discount: string;
  tax: string;
  total: string;
  amount_paid: string;
  notes: string | null;
  items: OrderItem[];
  created_at: string;
  updated_at: string;
  confirmed_at: string | null;
}

export interface OrderSummary {
  id: string;
  order_number: string;
  customer_id: string;
  customer_name: string;
  status: OrderStatus;
  payment_status: OrderPaymentStatus;
  total: string;
  created_at: string;
}

export interface OrderItemPayload {
  product_id: string;
  quantity: number;
  unit_price?: string | null;
  discount?: string;
  tax?: string;
}

export interface OrderPayload {
  customer_id: string;
  items: OrderItemPayload[];
  discount?: string;
  tax?: string;
  notes?: string | null;
}
