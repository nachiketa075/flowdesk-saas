import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, ShoppingCart } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { Select } from "@/components/ui/Select";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { OrderFormModal } from "@/features/orders/OrderFormModal";
import { useOrders } from "@/features/orders/hooks";
import { formatMoney } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errors";
import type { OrderPaymentStatus, OrderStatus } from "@/types/order";

const STATUS_VARIANT: Record<OrderStatus, "gray" | "brand" | "green" | "red" | "amber"> = {
  PENDING: "gray",
  CONFIRMED: "brand",
  PROCESSING: "amber",
  SHIPPED: "brand",
  DELIVERED: "green",
  CANCELLED: "red",
  REFUNDED: "red",
};

const PAYMENT_STATUS_VARIANT: Record<OrderPaymentStatus, "gray" | "brand" | "green" | "red" | "amber"> = {
  PENDING: "gray",
  PARTIALLY_PAID: "amber",
  PAID: "green",
  FAILED: "red",
  REFUNDED: "red",
};

export function OrdersPage() {
  const { hasPermission, user } = useAuth();
  const currency = user?.business_currency ?? "USD";
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<OrderStatus | "">("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const { data, isLoading, isError, error, refetch } = useOrders({ page, search, status: status || undefined });
  const canCreate = hasPermission("orders:create");

  const resetToFirstPage = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Orders</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Track and manage customer orders.</p>
        </div>
        {canCreate && (
          <Button onClick={() => setIsCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New order
          </Button>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={resetToFirstPage(setSearch)} placeholder="Search by order number..." />
        <Select
          className="h-10 w-44"
          value={status}
          onChange={(e) => resetToFirstPage(setStatus)(e.target.value as OrderStatus | "")}
        >
          <option value="">All statuses</option>
          <option value="PENDING">Pending</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="PROCESSING">Processing</option>
          <option value="SHIPPED">Shipped</option>
          <option value="DELIVERED">Delivered</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="REFUNDED">Refunded</option>
        </Select>
      </div>

      <Card className="mt-4 overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
            <p className="text-sm text-gray-500 dark:text-gray-400">Could not load orders. {getErrorMessage(error)}</p>
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={ShoppingCart}
            title={search || status ? "No matching orders" : "No orders yet"}
            description={search || status ? "Try adjusting your filters." : "Create your first order to get started."}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Order</th>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Payment</th>
                  <th className="px-5 py-3 font-medium">Total</th>
                  <th className="px-5 py-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.items.map((o) => (
                  <tr key={o.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="px-5 py-3">
                      <Link
                        to={`/orders/${o.id}`}
                        className="font-medium text-gray-900 hover:text-brand-600 dark:text-gray-100 dark:hover:text-brand-400"
                      >
                        {o.order_number}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{o.customer_name}</td>
                    <td className="px-5 py-3">
                      <Badge variant={STATUS_VARIANT[o.status]}>{o.status}</Badge>
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={PAYMENT_STATUS_VARIANT[o.payment_status]}>
                        {o.payment_status.replace("_", " ")}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-gray-700 dark:text-gray-300">{formatMoney(o.total, currency)}</td>
                    <td className="px-5 py-3 text-gray-500 dark:text-gray-400">
                      {new Date(o.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && <Pagination meta={data.meta} onPageChange={setPage} itemLabel="orders" />}
      </Card>

      <OrderFormModal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} />
    </div>
  );
}
