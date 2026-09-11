import { useState } from "react";
import { Link } from "react-router-dom";
import { FileText } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { Select } from "@/components/ui/Select";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useInvoices } from "@/features/invoices/hooks";
import { formatMoney } from "@/utils/currency";
import type { InvoiceStatus } from "@/types/invoice";

const STATUS_VARIANT: Record<InvoiceStatus, "gray" | "brand" | "green" | "red" | "amber"> = {
  DRAFT: "gray",
  ISSUED: "brand",
  PARTIALLY_PAID: "amber",
  PAID: "green",
  OVERDUE: "red",
  CANCELLED: "red",
};

export function InvoicesPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<InvoiceStatus | "">("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState("created_at:desc");
  const [sortBy, sortOrder] = sort.split(":") as ["invoice_date" | "due_date" | "total" | "created_at", "asc" | "desc"];
  const { data, isLoading, isError } = useInvoices({
    page,
    search,
    status: status || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    sortBy,
    sortOrder,
  });
  const filtered = Boolean(search || status || dateFrom || dateTo);
  const resetPage = () => setPage(1);

  return (
    <div>
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Invoices</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Issue invoices and track every outstanding balance.</p>
      </div>

      <div className="mt-6 flex flex-wrap items-end gap-3">
        <SearchInput value={search} onChange={(value) => { setSearch(value); resetPage(); }} placeholder="Search invoice or customer..." />
        <Select className="w-44" value={status} onChange={(event) => { setStatus(event.target.value as InvoiceStatus | ""); resetPage(); }}>
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="ISSUED">Issued</option>
          <option value="PARTIALLY_PAID">Partially paid</option>
          <option value="PAID">Paid</option>
          <option value="OVERDUE">Overdue</option>
          <option value="CANCELLED">Cancelled</option>
        </Select>
        <Input label="From" type="date" value={dateFrom} onChange={(event) => { setDateFrom(event.target.value); resetPage(); }} className="w-40" />
        <Input label="To" type="date" value={dateTo} onChange={(event) => { setDateTo(event.target.value); resetPage(); }} className="w-40" />
        <Select className="w-48" value={sort} onChange={(event) => { setSort(event.target.value); resetPage(); }}>
          <option value="created_at:desc">Newest created</option>
          <option value="invoice_date:desc">Invoice date: newest</option>
          <option value="invoice_date:asc">Invoice date: oldest</option>
          <option value="due_date:asc">Due date: soonest</option>
          <option value="total:desc">Total: highest</option>
          <option value="total:asc">Total: lowest</option>
        </Select>
      </div>

      <Card className="mt-4 overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={6} cols={8} />
        ) : isError ? (
          <EmptyState icon={FileText} title="Could not load invoices" description="Refresh the page to try again." />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={filtered ? "No matching invoices" : "No invoices yet"}
            description={filtered ? "Try adjusting your filters." : "Generate an invoice from an order to get started."}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                <tr>
                  {['Invoice #', 'Customer', 'Order', 'Invoice date', 'Due date', 'Total', 'Paid', 'Balance', 'Status'].map((heading) => (
                    <th key={heading} className="whitespace-nowrap px-5 py-3 font-medium">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.items.map((invoice) => (
                  <tr key={invoice.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="whitespace-nowrap px-5 py-3"><Link to={`/invoices/${invoice.id}`} className="font-medium text-gray-900 hover:text-brand-600 dark:text-gray-100 dark:hover:text-brand-400">{invoice.invoice_number}</Link></td>
                    <td className="whitespace-nowrap px-5 py-3 text-gray-600 dark:text-gray-300">{invoice.customer_name}</td>
                    <td className="whitespace-nowrap px-5 py-3"><Link to={`/orders/${invoice.order_id}`} className="text-brand-600 hover:underline dark:text-brand-400">{invoice.order_number}</Link></td>
                    <td className="whitespace-nowrap px-5 py-3 text-gray-500">{new Date(`${invoice.invoice_date}T00:00:00`).toLocaleDateString()}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-gray-500">{new Date(`${invoice.due_date}T00:00:00`).toLocaleDateString()}</td>
                    <td className="whitespace-nowrap px-5 py-3 font-medium text-gray-900 dark:text-gray-100">{formatMoney(invoice.total, invoice.currency)}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-gray-600 dark:text-gray-300">{formatMoney(invoice.amount_paid, invoice.currency)}</td>
                    <td className="whitespace-nowrap px-5 py-3 font-medium text-gray-900 dark:text-gray-100">{formatMoney(invoice.balance_due, invoice.currency)}</td>
                    <td className="whitespace-nowrap px-5 py-3"><Badge variant={STATUS_VARIANT[invoice.status]}>{invoice.status.replace("_", " ")}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pagination meta={data.meta} onPageChange={setPage} itemLabel="invoices" />}
      </Card>
    </div>
  );
}
