import { useState } from "react";
import { Link } from "react-router-dom";
import { Pencil, Wallet } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { usePayments } from "@/features/payments/hooks";
import { EditPaymentModal } from "@/features/payments/EditPaymentModal";
import { useAuth } from "@/context/AuthContext";
import { formatMoney } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errors";
import type { Payment, PaymentRecordStatus } from "@/types/payment";

const STATUS_VARIANT: Record<PaymentRecordStatus, "gray" | "green" | "red" | "amber"> = {
  PENDING: "gray",
  COMPLETED: "green",
  FAILED: "red",
  REFUNDED: "amber",
};

export function PaymentsPage() {
  const [page, setPage] = useState(1);
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);
  const { data, isLoading, isError, error, refetch } = usePayments({ page });
  const { hasPermission, user } = useAuth();
  const canUpdate = hasPermission("payments:update");
  const currency = user?.business_currency ?? "USD";

  return (
    <div>
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Payments</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">All payments recorded against orders.</p>
      </div>

      <Card className="mt-4 overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
            <p className="text-sm text-gray-500 dark:text-gray-400">Could not load payments. {getErrorMessage(error)}</p>
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <EmptyState icon={Wallet} title="No payments yet" description="Payments recorded against orders will appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Order</th>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Amount</th>
                  <th className="px-5 py-3 font-medium">Method</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Date</th>
                  {canUpdate && <th className="px-5 py-3"><span className="sr-only">Actions</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.items.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="px-5 py-3">
                      <Link
                        to={`/orders/${p.order_id}`}
                        className="font-medium text-gray-900 hover:text-brand-600 dark:text-gray-100 dark:hover:text-brand-400"
                      >
                        {p.order_number}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{p.customer_name}</td>
                    <td className="px-5 py-3 font-medium text-gray-900 dark:text-gray-100">
                      {formatMoney(p.amount, currency)}
                    </td>
                    <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{p.method.replace("_", " ")}</td>
                    <td className="px-5 py-3">
                      <Badge variant={STATUS_VARIANT[p.status]}>{p.status}</Badge>
                    </td>
                    <td className="px-5 py-3 text-gray-500 dark:text-gray-400">
                      {new Date(p.paid_at).toLocaleString()}
                    </td>
                    {canUpdate && <td className="px-5 py-3 text-right"><button onClick={() => setEditingPayment(p)} aria-label={`Edit payment for ${p.order_number}`} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"><Pencil className="h-3.5 w-3.5" /> Edit</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && <Pagination meta={data.meta} onPageChange={setPage} itemLabel="payments" />}
      </Card>
      <EditPaymentModal payment={editingPayment} isOpen={editingPayment !== null} onClose={() => setEditingPayment(null)} />
    </div>
  );
}
