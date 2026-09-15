import { useState } from "react";
import { Link } from "react-router-dom";
import { FileSignature, Plus } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { Select } from "@/components/ui/Select";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { QuotationFormModal } from "@/features/quotations/QuotationFormModal";
import { useQuotations } from "@/features/quotations/hooks";
import { formatMoney } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errors";
import type { QuotationStatus } from "@/types/quotation";

const STATUS_VARIANT: Record<QuotationStatus, "gray" | "brand" | "green" | "red" | "amber"> = {
  DRAFT: "gray",
  SENT: "brand",
  ACCEPTED: "green",
  REJECTED: "red",
  EXPIRED: "amber",
  CONVERTED: "brand",
};

export function QuotationsPage() {
  const { hasPermission } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<QuotationStatus | "">("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuotations({ page, search, status: status || undefined });
  const canCreate = hasPermission("quotations:create");

  const resetToFirstPage = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Quotations</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Create estimates for customers and convert accepted ones into orders.
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setIsCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New quotation
          </Button>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={resetToFirstPage(setSearch)}
          placeholder="Search by quotation number or customer..."
        />
        <Select
          className="h-10 w-44"
          value={status}
          onChange={(e) => resetToFirstPage(setStatus)(e.target.value as QuotationStatus | "")}
        >
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="SENT">Sent</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="REJECTED">Rejected</option>
          <option value="EXPIRED">Expired</option>
          <option value="CONVERTED">Converted</option>
        </Select>
      </div>

      <Card className="mt-4 overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Could not load quotations. {getErrorMessage(error)}
            </p>
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={FileSignature}
            title={search || status ? "No matching quotations" : "No quotations yet"}
            description={
              search || status
                ? "Try adjusting your filters."
                : "Create your first quotation to send an estimate to a customer."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Quotation #</th>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Issue date</th>
                  <th className="px-5 py-3 font-medium">Valid until</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.items.map((q) => (
                  <tr key={q.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="px-5 py-3">
                      <Link
                        to={`/quotations/${q.id}`}
                        className="font-medium text-gray-900 hover:text-brand-600 dark:text-gray-100 dark:hover:text-brand-400"
                      >
                        {q.quotation_number}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{q.customer_name}</td>
                    <td className="px-5 py-3 text-gray-500 dark:text-gray-400">
                      {new Date(q.issue_date).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-3 text-gray-500 dark:text-gray-400">
                      {new Date(q.valid_until).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={STATUS_VARIANT[q.status]}>{q.status}</Badge>
                    </td>
                    <td className="px-5 py-3 text-gray-700 dark:text-gray-300">{formatMoney(q.total, q.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && <Pagination meta={data.meta} onPageChange={setPage} itemLabel="quotations" />}
      </Card>

      <QuotationFormModal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} />
    </div>
  );
}
