import type { PaginationMeta } from "./api";

export type ReportTab = "overview" | "sales" | "revenue" | "products" | "inventory" | "customers" | "payments" | "invoices";
export type ExportableReport = Exclude<ReportTab, "overview" | "revenue">;
export type ReportPreset = "today" | "last_7_days" | "last_30_days" | "this_month" | "last_month" | "this_quarter" | "this_year" | "custom";
export type ReportGroup = "daily" | "weekly" | "monthly";

export interface ReportMeta {
  timezone: "UTC";
  currency: string;
  start: string;
  end_exclusive: string;
  preset: ReportPreset;
  group: ReportGroup;
  pagination?: PaginationMeta;
}

export interface ReportEnvelope<T> { success: true; data: T; meta: ReportMeta }
export interface TimelinePoint { period: string; order_count?: number; units_sold?: number; net_sales?: string; collected?: string; refunded?: string }

export interface SalesRow { order_id: string; order_number: string; order_date: string; status: string; customer_name: string; gross_sales: string; discounts: string; taxes: string; net_sales: string }
export interface SalesReport {
  summary: { order_count: number; units_sold: number; gross_sales: string; discounts: string; taxes: string; net_sales: string; average_order_value: string };
  timeline: TimelinePoint[];
  items: SalesRow[];
}
export interface ComparisonMetric { current_period: number | string; previous_period: number | string; change_percent: number | null }
export interface RevenueReport {
  summary: { total_invoiced: string; total_collected: string; outstanding: string; refunds: string; net_collected: string; average_payment: string };
  timeline: TimelinePoint[];
}
export interface ProductRow { product_id: string; product_name: string; sku: string; category_name: string | null; supplier_name: string | null; current_stock: number; units_sold: number; gross_sales: string; discounts: string; net_sales: string; order_count: number }
export interface ProductReport { items: ProductRow[] }
export interface InventoryRow { product_id: string; product_name: string; sku: string; category_name: string | null; supplier_name: string | null; current_stock: number; minimum_stock: number; inventory_status: "HEALTHY" | "LOW_STOCK" | "OUT_OF_STOCK"; movement_count: number; stock_in: number; stock_out: number; inventory_value: string }
export interface InventoryReport { summary: { total_products: number; low_stock_products: number; out_of_stock_products: number; inventory_value: string }; items: InventoryRow[] }
export interface CustomerRow { customer_id: string; customer_name: string; company: string | null; total_orders: number; total_invoiced: string; total_paid: string; outstanding_balance: string; average_order_value: string; last_order_date: string | null }
export interface CustomerReport { items: CustomerRow[] }
export interface PaymentRow { id: string; order_id: string; order_number: string; invoice_id: string | null; customer_name: string; amount: string; method: string; status: string; reference_number: string | null; paid_at: string }
export interface PaymentReport { summary: { total_payments: number; collected_amount: string; pending_amount: string; failed_payments: number; refunded_amount: string }; methods: { method: string; payment_count: number; amount: string }[]; timeline: TimelinePoint[]; items: PaymentRow[] }
export interface InvoiceRow { id: string; invoice_number: string; order_id: string; order_number: string; customer_id: string; customer_name: string; status: string; invoice_date: string; due_date: string; currency: string; total: string; amount_paid: string; balance_due: string }
export interface InvoiceReport { summary: { total_invoices: number; draft: number; issued: number; partially_paid: number; paid: number; overdue: number; cancelled: number; total_invoiced: string; amount_paid: string; outstanding: string; overdue_amount: string }; aging: { current: string; days_1_30: string; days_31_60: string; days_61_90: string; days_90_plus: string }; items: InvoiceRow[] }
export interface OverviewReport { sales: SalesReport["summary"]; revenue: RevenueReport["summary"]; inventory: InventoryReport["summary"]; invoices: InvoiceReport["summary"]; customer_count: number; sales_timeline: TimelinePoint[]; revenue_timeline: TimelinePoint[]; comparison: Record<"orders" | "net_sales" | "total_invoiced" | "total_collected" | "outstanding" | "net_collected", ComparisonMetric> }

export type ReportData = OverviewReport | SalesReport | RevenueReport | ProductReport | InventoryReport | CustomerReport | PaymentReport | InvoiceReport;
