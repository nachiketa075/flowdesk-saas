import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { useCategories } from "@/features/categories/hooks";
import { useAllCustomers } from "@/features/customers/hooks";
import { useAllSuppliers } from "@/features/suppliers/hooks";
import type { ReportFilters } from "@/api/reports";
import type { ReportGroup, ReportPreset, ReportTab } from "@/types/report";

const PRESETS: { value: ReportPreset; label: string }[] = [
  { value: "today", label: "Today" }, { value: "last_7_days", label: "Last 7 days" }, { value: "last_30_days", label: "Last 30 days" },
  { value: "this_month", label: "This month" }, { value: "last_month", label: "Last month" }, { value: "this_quarter", label: "This quarter" },
  { value: "this_year", label: "This year" }, { value: "custom", label: "Custom range" },
];

export function ReportFiltersPanel({ tab, filters, onChange }: { tab: ReportTab; filters: ReportFilters; onChange: (update: Partial<ReportFilters>) => void }) {
  const customerRelevant = ["sales", "revenue", "customers", "payments", "invoices"].includes(tab);
  const productRelevant = ["sales", "products", "inventory"].includes(tab);
  const { data: customers } = useAllCustomers(customerRelevant);
  const { data: categories } = useCategories(undefined, productRelevant);
  const { data: suppliers } = useAllSuppliers(productRelevant);

  return <Card className="overflow-hidden"><div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
    <Select label="Date range" value={filters.preset} onChange={(event) => onChange({ preset: event.target.value as ReportPreset })}>{PRESETS.map((preset) => <option key={preset.value} value={preset.value}>{preset.label}</option>)}</Select>
    <Select label="Group by" value={filters.group} onChange={(event) => onChange({ group: event.target.value as ReportGroup })}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></Select>
    {filters.preset === "custom" && <><Input label="Start date" type="date" value={filters.startDate ?? ""} onChange={(event) => onChange({ startDate: event.target.value })} /><Input label="End date" type="date" value={filters.endDate ?? ""} onChange={(event) => onChange({ endDate: event.target.value })} /></>}
    {customerRelevant && <Select label="Customer" value={filters.customerId ?? ""} onChange={(event) => onChange({ customerId: event.target.value })}><option value="">All customers</option>{customers?.items.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</Select>}
    {productRelevant && <Select label={tab === "sales" ? "Order contains category" : "Category"} value={filters.categoryId ?? ""} onChange={(event) => onChange({ categoryId: event.target.value })}><option value="">All categories</option>{categories?.items.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select>}
    {productRelevant && <Select label={tab === "sales" ? "Order contains supplier" : "Supplier"} value={filters.supplierId ?? ""} onChange={(event) => onChange({ supplierId: event.target.value })}><option value="">All suppliers</option>{suppliers?.items.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</Select>}
    {tab === "sales" && <Select label="Order status" value={filters.orderStatus ?? ""} onChange={(event) => onChange({ orderStatus: event.target.value })}><option value="">All recognized sales</option>{["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"].map((status) => <option key={status} value={status}>{status}</option>)}</Select>}
    {tab === "products" && <Select label="Sort products" value={filters.productSort ?? "revenue"} onChange={(event) => onChange({ productSort: event.target.value as ReportFilters["productSort"] })}><option value="revenue">Net sales</option><option value="units_sold">Units sold</option><option value="order_count">Order count</option></Select>}
    {tab === "customers" && <Select label="Rank customers" value={filters.customerSort ?? "value"} onChange={(event) => onChange({ customerSort: event.target.value as ReportFilters["customerSort"] })}><option value="value">Highest value</option><option value="frequency">Most frequent</option><option value="outstanding">Outstanding balance</option></Select>}
    {(tab === "products" || tab === "customers") && <Select label="Sort direction" value={filters.sortOrder ?? "desc"} onChange={(event) => onChange({ sortOrder: event.target.value as "asc" | "desc" })}><option value="desc">Highest first</option><option value="asc">Lowest first</option></Select>}
    {tab === "payments" && <><Select label="Payment status" value={filters.paymentStatus ?? ""} onChange={(event) => onChange({ paymentStatus: event.target.value })}><option value="">All statuses</option><option value="COMPLETED">Completed</option><option value="PENDING">Pending</option><option value="FAILED">Failed</option><option value="REFUNDED">Refunded</option></Select><Select label="Payment method" value={filters.paymentMethod ?? ""} onChange={(event) => onChange({ paymentMethod: event.target.value })}><option value="">All methods</option>{["CASH", "CARD", "BANK_TRANSFER", "CHEQUE", "ONLINE", "OTHER"].map((method) => <option key={method} value={method}>{method.replaceAll("_", " ")}</option>)}</Select></>}
    {tab === "invoices" && <Select label="Invoice status" value={filters.invoiceStatus ?? ""} onChange={(event) => onChange({ invoiceStatus: event.target.value })}><option value="">All statuses</option>{["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE", "CANCELLED"].map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</Select>}
  </div><p className="border-t border-gray-100 px-4 py-2 text-xs text-gray-500 dark:border-gray-800">Dates use UTC and an inclusive start/exclusive end boundary.</p></Card>;
}
