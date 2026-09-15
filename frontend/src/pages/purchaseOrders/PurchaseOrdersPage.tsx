import { useState } from "react";
import { Link } from "react-router-dom";
import { PackagePlus, Plus } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { Select } from "@/components/ui/Select";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { PurchaseOrderFormModal } from "@/features/purchaseOrders/PurchaseOrderFormModal";
import { usePurchaseOrders } from "@/features/purchaseOrders/hooks";
import { formatMoney } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errors";
import type { PurchaseOrderStatus } from "@/types/purchaseOrder";

const STATUS_VARIANT: Record<PurchaseOrderStatus, "gray" | "brand" | "green" | "red" | "amber"> = {
  DRAFT: "gray",
  ORDERED: "brand",
  PARTIALLY_RECEIVED: "amber",
  RECEIVED: "green",
  CANCELLED: "red",
};

export function PurchaseOrdersPage() {
  const { hasPermission } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<PurchaseOrderStatus | "">("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const { data, isLoading, isError, error, refetch } = usePurchaseOrders({ page, search, status: status || undefined });
  const canCreate = hasPermission("purchase_orders:create");

  const resetToFirstPage = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Purchase Orders</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Order stock from suppliers and receive goods into inventory.
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setIsCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New purchase order
          </Button>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={resetToFirstPage(setSearch)}
          placeholder="Search by PO number or supplier..."
        />
        <Select
          className="h-10 w-48"
          value={status}
          onChange={(e) => resetToFirstPage(setStatus)(e.target.value as PurchaseOrderStatus | "")}
        >
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="ORDERED">Ordered</option>
          <option value="PARTIALLY_RECEIVED">Partially received</option>
          <option value="RECEIVED">Received</option>
          <option value="CANCELLED">Cancelled</option>
        </Select>
      </div>

      <Card className="mt-4 overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Could not load purchase orders. {getErrorMessage(error)}
            </p>
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={PackagePlus}
            title={search || status ? "No matching purchase orders" : "No purchase orders yet"}
            description={
              search || status
                ? "Try adjusting your filters."
                : "Create your first purchase order to restock from a supplier."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">PO number</th>
                  <th className="px-5 py-3 font-medium">Supplier</th>
                  <th className="px-5 py-3 font-medium">Order date</th>
                  <th className="px-5 py-3 font-medium">Expected</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.items.map((po) => (
                  <tr key={po.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="px-5 py-3">
                      <Link
                        to={`/purchase-orders/${po.id}`}
                        className="font-medium text-gray-900 hover:text-brand-600 dark:text-gray-100 dark:hover:text-brand-400"
                      >
                        {po.purchase_order_number}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{po.supplier_name}</td>
                    <td className="px-5 py-3 text-gray-500 dark:text-gray-400">
                      {new Date(po.order_date).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-3 text-gray-500 dark:text-gray-400">
                      {po.expected_delivery_date ? new Date(po.expected_delivery_date).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={STATUS_VARIANT[po.status]}>{po.status.replace("_", " ")}</Badge>
                    </td>
                    <td className="px-5 py-3 text-gray-700 dark:text-gray-300">{formatMoney(po.total, po.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && <Pagination meta={data.meta} onPageChange={setPage} itemLabel="purchase orders" />}
      </Card>

      <PurchaseOrderFormModal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} />
    </div>
  );
}
