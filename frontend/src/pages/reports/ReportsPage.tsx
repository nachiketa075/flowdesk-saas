import { useState } from "react";
import { BarChart3, Download, Scale } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton, TableSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useExportReport, useReport } from "@/features/reports/hooks";
import { ReportFiltersPanel } from "@/features/reports/ReportFiltersPanel";
import { CustomersView, InventoryView, InvoicesView, OverviewView, PaymentsView, ProductsView, RevenueView, SalesView } from "@/features/reports/ReportViews";
import type { ReportFilters } from "@/api/reports";
import type { CustomerReport, ExportableReport, InventoryReport, InvoiceReport, OverviewReport, PaymentReport, ProductReport, ReportData, ReportTab, RevenueReport, SalesReport } from "@/types/report";

const TABS: { value: ReportTab; label: string }[] = [
  { value: "overview", label: "Overview" }, { value: "sales", label: "Sales" }, { value: "revenue", label: "Revenue" },
  { value: "products", label: "Products" }, { value: "inventory", label: "Inventory" }, { value: "customers", label: "Customers" },
  { value: "payments", label: "Payments" }, { value: "invoices", label: "Invoices" },
];

function ReportContent({ tab, data, currency, compare }: { tab: ReportTab; data: ReportData; currency: string; compare: boolean }) {
  if (tab === "overview") return <OverviewView report={data as OverviewReport} currency={currency} compare={compare} />;
  if (tab === "sales") return <SalesView report={data as SalesReport} currency={currency} />;
  if (tab === "revenue") return <RevenueView report={data as RevenueReport} currency={currency} />;
  if (tab === "products") return <ProductsView report={data as ProductReport} currency={currency} />;
  if (tab === "inventory") return <InventoryView report={data as InventoryReport} currency={currency} />;
  if (tab === "customers") return <CustomersView report={data as CustomerReport} currency={currency} />;
  if (tab === "payments") return <PaymentsView report={data as PaymentReport} currency={currency} />;
  return <InvoicesView report={data as InvoiceReport} currency={currency} />;
}

export function ReportsPage() {
  const [tab, setTab] = useState<ReportTab>("overview");
  const [page, setPage] = useState(1);
  const [compare, setCompare] = useState(false);
  const [filters, setFilters] = useState<ReportFilters>({ preset: "last_30_days", group: "daily" });
  const { hasPermission } = useAuth();
  const report = useReport(tab, filters, page);
  const exporter = useExportReport();
  const canExport = tab !== "overview" && tab !== "revenue" && hasPermission("reports:export");

  function changeFilter(update: Partial<ReportFilters>) { setFilters((current) => ({ ...current, ...update })); setPage(1); }
  function selectTab(next: ReportTab) {
    setTab(next); setPage(1);
    setFilters((current) => ({ preset: current.preset, group: current.group, startDate: current.startDate, endDate: current.endDate }));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div><h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Reports</h1><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Historical business analysis from orders, invoices, payments, customers, and inventory.</p></div>
        <div className="flex items-center gap-2">
          {tab === "overview" && <Button variant={compare ? "secondary" : "outline"} onClick={() => setCompare((value) => !value)}><Scale className="h-4 w-4" />{compare ? "Comparing to previous period" : "Compare to previous period"}</Button>}
          {canExport && <Button variant="outline" isLoading={exporter.isPending} onClick={() => exporter.mutate({ report: tab as ExportableReport, filters })}><Download className="h-4 w-4" />Export CSV</Button>}
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto border-b border-gray-200 px-2 dark:border-gray-800"><div className="flex min-w-max" role="tablist" aria-label="Report categories">{TABS.map((item) => <button key={item.value} role="tab" aria-selected={tab === item.value} onClick={() => selectTab(item.value)} className={`border-b-2 px-4 py-3 text-sm font-medium ${tab === item.value ? "border-brand-600 text-brand-600" : "border-transparent text-gray-500 hover:text-gray-900 dark:hover:text-gray-100"}`}>{item.label}</button>)}</div></div>
      </Card>
      <ReportFiltersPanel tab={tab} filters={filters} onChange={changeFilter} />

      {exporter.isError && <p role="alert" className="text-sm text-red-600">CSV export failed. Please try again.</p>}
      {report.isLoading ? <div className="space-y-4"><div className="grid gap-3 sm:grid-cols-4">{Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-24" />)}</div><Card><TableSkeleton rows={6} cols={6} /></Card></div>
        : report.isError ? <Card><EmptyState icon={BarChart3} title="Could not load this report" description="Check your connection and try again." action={<Button variant="outline" onClick={() => report.refetch()}>Try again</Button>} /></Card>
        : report.data ? <><ReportContent tab={tab} data={report.data.data} currency={report.data.meta.currency} compare={compare} />{report.data.meta.pagination && <Card><Pagination meta={report.data.meta.pagination} onPageChange={setPage} itemLabel="records" /></Card>}</>
        : filters.preset === "custom" ? <Card><EmptyState icon={BarChart3} title="Choose a custom range" description="Select both a start and end date to run the report." /></Card> : null}
    </div>
  );
}
