import { BarChart3 } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";

import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { cardEnter, cardHover, staggerContainer } from "@/components/motion/variants";
import { formatMoney as money } from "@/utils/currency";
import { ReportChart } from "./ReportChart";
import type { ComparisonMetric, CustomerReport, InventoryReport, InvoiceReport, OverviewReport, PaymentReport, ProductReport, RevenueReport, SalesReport } from "@/types/report";

function ChangeBadge({ metric }: { metric?: ComparisonMetric }) {
  if (!metric || metric.change_percent === null) return <span className="text-xs text-gray-400">vs previous period —</span>;
  const positive = metric.change_percent >= 0;
  return <Badge variant={positive ? "green" : "red"}>{positive ? "+" : ""}{metric.change_percent}% vs previous period</Badge>;
}

function Metrics({ items, currency }: { items: { label: string; value: string | number; money?: boolean; note?: string; comparison?: ComparisonMetric }[]; currency: string }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
      variants={reduceMotion ? undefined : staggerContainer}
    >
      {items.map((item) => (
        <motion.div key={item.label} variants={reduceMotion ? undefined : cardEnter} whileHover={reduceMotion ? undefined : cardHover}>
          <Card>
            <CardContent>
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{item.label}</p>
              <p className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-100">{item.money ? money(String(item.value), currency) : item.value}</p>
              {item.comparison !== undefined && <div className="mt-2"><ChangeBadge metric={item.comparison} /></div>}
              {item.note && <p className="mt-1 text-xs text-gray-500">{item.note}</p>}
            </CardContent>
          </Card>
        </motion.div>
      ))}
    </motion.div>
  );
}

function Table({ headers, rows }: { headers: string[]; rows: React.ReactNode[][] }) {
  if (rows.length === 0) return <EmptyState icon={BarChart3} title="No records found" description="No report records match this period and filters." />;
  return <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800"><tr>{headers.map((header) => <th key={header} className="whitespace-nowrap px-5 py-3 font-medium">{header}</th>)}</tr></thead><tbody className="divide-y divide-gray-100 dark:divide-gray-800">{rows.map((cells, rowIndex) => <tr key={rowIndex} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">{cells.map((cell, cellIndex) => <td key={cellIndex} className="whitespace-nowrap px-5 py-3 text-gray-600 dark:text-gray-300">{cell}</td>)}</tr>)}</tbody></table></div>;
}

export function OverviewView({ report, currency, compare }: { report: OverviewReport; currency: string; compare: boolean }) {
  const c = report.comparison;
  return <div className="space-y-4"><Metrics currency={currency} items={[
    { label: "Net collected", value: report.revenue.net_collected, money: true, comparison: compare ? c.net_collected : undefined },
    { label: "Orders", value: report.sales.order_count, comparison: compare ? c.orders : undefined },
    { label: "Invoiced", value: report.revenue.total_invoiced, money: true, comparison: compare ? c.total_invoiced : undefined },
    { label: "Outstanding", value: report.revenue.outstanding, money: true, comparison: compare ? c.outstanding : undefined },
    { label: "Customers", value: report.customer_count }, { label: "Low stock", value: report.inventory.low_stock_products },
  ]} /><div className="grid gap-4 xl:grid-cols-2"><ReportChart title="Net sales over time" data={report.sales_timeline} dataKey="net_sales" currency={currency} /><ReportChart title="Collections over time" data={report.revenue_timeline} dataKey="collected" currency={currency} /></div></div>;
}

export function SalesView({ report, currency }: { report: SalesReport; currency: string }) {
  const s = report.summary;
  return <div className="space-y-4"><Metrics currency={currency} items={[
    { label: "Orders", value: s.order_count }, { label: "Units sold", value: s.units_sold }, { label: "Gross sales", value: s.gross_sales, money: true },
    { label: "Discounts", value: s.discounts, money: true }, { label: "Taxes", value: s.taxes, money: true }, { label: "Net sales", value: s.net_sales, money: true },
    { label: "Average order value", value: s.average_order_value, money: true },
  ]} /><ReportChart title="Net sales over time" data={report.timeline} dataKey="net_sales" currency={currency} /><Card><CardHeader><CardTitle>Order detail</CardTitle></CardHeader><Table headers={["Date", "Order #", "Customer", "Status", "Gross", "Discount", "Tax", "Net"]} rows={report.items.map((row) => [new Date(row.order_date).toLocaleDateString(), row.order_number, row.customer_name, <Badge variant="brand">{row.status}</Badge>, money(row.gross_sales, currency), money(row.discounts, currency), money(row.taxes, currency), money(row.net_sales, currency)])} /></Card></div>;
}

export function RevenueView({ report, currency }: { report: RevenueReport; currency: string }) {
  const s = report.summary;
  return <div className="space-y-4"><Metrics currency={currency} items={[
    { label: "Total invoiced", value: s.total_invoiced, money: true }, { label: "Total collected", value: s.total_collected, money: true },
    { label: "Outstanding", value: s.outstanding, money: true }, { label: "Refunds", value: s.refunds, money: true },
    { label: "Net collected", value: s.net_collected, money: true }, { label: "Average payment", value: s.average_payment, money: true },
  ]} /><ReportChart title="Collections over time" data={report.timeline} dataKey="collected" currency={currency} /></div>;
}

export function ProductsView({ report, currency }: { report: ProductReport; currency: string }) {
  return <Card><CardHeader><CardTitle>Product performance</CardTitle></CardHeader><Table headers={["Product", "SKU", "Category", "Supplier", "Units", "Gross", "Discounts", "Net sales", "Orders", "Stock"]} rows={report.items.map((row) => [row.product_name, row.sku, row.category_name ?? "—", row.supplier_name ?? "—", row.units_sold, money(row.gross_sales, currency), money(row.discounts, currency), money(row.net_sales, currency), row.order_count, row.current_stock])} /></Card>;
}

export function InventoryView({ report, currency }: { report: InventoryReport; currency: string }) {
  return <div className="space-y-4"><Metrics currency={currency} items={[{ label: "Products", value: report.summary.total_products }, { label: "Low stock", value: report.summary.low_stock_products }, { label: "Out of stock", value: report.summary.out_of_stock_products }, { label: "Current valuation", value: report.summary.inventory_value, money: true, note: "Current stock × current cost" }]} /><Card><CardHeader><CardTitle>Inventory detail</CardTitle></CardHeader><Table headers={["Product", "SKU", "Category", "Supplier", "Stock", "Minimum", "Status", "Movements", "Stock in", "Stock out", "Value"]} rows={report.items.map((row) => [row.product_name, row.sku, row.category_name ?? "—", row.supplier_name ?? "—", row.current_stock, row.minimum_stock, <Badge variant={row.inventory_status === "HEALTHY" ? "green" : row.inventory_status === "LOW_STOCK" ? "amber" : "red"}>{row.inventory_status.replaceAll("_", " ")}</Badge>, row.movement_count, row.stock_in, row.stock_out, money(row.inventory_value, currency)])} /></Card></div>;
}

export function CustomersView({ report, currency }: { report: CustomerReport; currency: string }) {
  return <Card><CardHeader><CardTitle>Customer value</CardTitle></CardHeader><Table headers={["Customer", "Company", "Orders", "Invoiced", "Paid", "Outstanding", "Average order", "Last order"]} rows={report.items.map((row) => [row.customer_name, row.company ?? "—", row.total_orders, money(row.total_invoiced, currency), money(row.total_paid, currency), money(row.outstanding_balance, currency), money(row.average_order_value, currency), row.last_order_date ? new Date(row.last_order_date).toLocaleDateString() : "—"])} /></Card>;
}

export function PaymentsView({ report, currency }: { report: PaymentReport; currency: string }) {
  const s = report.summary;
  return <div className="space-y-4"><Metrics currency={currency} items={[{ label: "Payments", value: s.total_payments }, { label: "Collected", value: s.collected_amount, money: true }, { label: "Pending", value: s.pending_amount, money: true }, { label: "Failed", value: s.failed_payments }, { label: "Refunded", value: s.refunded_amount, money: true }]} /><ReportChart title="Collected payments over time" data={report.timeline} dataKey="collected" currency={currency} /><Card><CardHeader><CardTitle>Payment detail</CardTitle></CardHeader><Table headers={["Order", "Customer", "Amount", "Method", "Status", "Reference", "Paid at"]} rows={report.items.map((row) => [row.order_number, row.customer_name, money(row.amount, currency), row.method.replaceAll("_", " "), <Badge variant={row.status === "COMPLETED" ? "green" : row.status === "FAILED" ? "red" : "amber"}>{row.status}</Badge>, row.reference_number ?? "—", new Date(row.paid_at).toLocaleString()])} /></Card></div>;
}

export function InvoicesView({ report, currency }: { report: InvoiceReport; currency: string }) {
  const s = report.summary;
  return <div className="space-y-4"><Metrics currency={currency} items={[{ label: "Invoices", value: s.total_invoices }, { label: "Total invoiced", value: s.total_invoiced, money: true }, { label: "Paid", value: s.amount_paid, money: true }, { label: "Outstanding", value: s.outstanding, money: true }, { label: "Overdue", value: s.overdue }, { label: "Overdue amount", value: s.overdue_amount, money: true }]} /><Card><CardHeader><CardTitle>Outstanding aging</CardTitle></CardHeader><CardContent><div className="grid gap-3 sm:grid-cols-5">{[["Current", report.aging.current], ["1–30 days", report.aging.days_1_30], ["31–60 days", report.aging.days_31_60], ["61–90 days", report.aging.days_61_90], ["90+ days", report.aging.days_90_plus]].map(([label, value]) => <div key={label} className="rounded-lg bg-gray-50 p-3 dark:bg-gray-800"><p className="text-xs text-gray-500">{label}</p><p className="mt-1 font-semibold text-gray-900 dark:text-gray-100">{money(value, currency)}</p></div>)}</div></CardContent></Card><Card><CardHeader><CardTitle>Invoice detail</CardTitle></CardHeader><Table headers={["Invoice", "Customer", "Status", "Invoice date", "Due date", "Total", "Paid", "Balance"]} rows={report.items.map((row) => [row.invoice_number, row.customer_name, <Badge variant={row.status === "PAID" ? "green" : row.status === "OVERDUE" ? "red" : "amber"}>{row.status.replaceAll("_", " ")}</Badge>, new Date(row.invoice_date).toLocaleDateString(), new Date(row.due_date).toLocaleDateString(), money(row.total, row.currency), money(row.amount_paid, row.currency), money(row.balance_due, row.currency)])} /></Card></div>;
}
