import type { OrderStatus } from "./order";

export interface DashboardPeriod {
  preset: string;
  start_date: string;
  end_date: string;
}

export interface DashboardMetrics {
  collected_revenue: string;
  orders: number;
  customers: number;
  products: number;
  outstanding_invoice_balance: string;
  low_stock_products: number;
}

export interface RevenueTrendPoint {
  period: string;
  collected: string;
}

export interface DashboardRecentOrder {
  id: string;
  order_number: string;
  customer_name: string;
  status: OrderStatus;
  total: string;
  currency: string;
  created_at: string;
}

export interface DashboardInventoryAlert {
  id: string;
  product_name: string;
  sku: string;
  current_stock: number;
  minimum_stock: number;
  stock_state: "OUT_OF_STOCK" | "LOW_STOCK";
}

export interface DashboardSummary {
  period: DashboardPeriod;
  currency: string;
  metrics: DashboardMetrics;
  revenue_trend: RevenueTrendPoint[];
  recent_orders: DashboardRecentOrder[];
  inventory_alerts: DashboardInventoryAlert[];
}
