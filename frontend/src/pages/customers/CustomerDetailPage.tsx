import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, FileText, Receipt } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/Skeleton";
import { useCustomer, useCustomerOrders, useCustomerSummary } from "@/features/customers/hooks";
import { formatMoney } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errors";

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-gray-900 dark:text-gray-100">{value || "—"}</dd>
    </div>
  );
}

export function CustomerDetailPage() {
  const { customerId } = useParams<{ customerId: string }>();
  const navigate = useNavigate();
  const [orderPage, setOrderPage] = useState(1);
  const { data: customer, isLoading, isError, error: customerError, refetch } = useCustomer(customerId);
  const summary = useCustomerSummary(customerId);
  const orders = useCustomerOrders(customerId, orderPage);

  return (
    <div>
      <Link
        to="/customers"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
      >
        <ArrowLeft className="h-4 w-4" /> Back to customers
      </Link>

      {isLoading ? (
        <div className="mt-4 flex flex-col gap-3">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : isError ? (
        <div className="mt-4 flex flex-col items-center gap-3 px-5 py-12 text-center">
          <p className="text-sm text-gray-500 dark:text-gray-400">Could not load customer. {getErrorMessage(customerError)}</p>
          <Button variant="outline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : customer ? (
        <>
          <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{customer.name}</h1>
              {customer.company && (
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{customer.company}</p>
              )}
            </div>
            <Button variant="outline" onClick={() => navigate(`/customers/${customerId}/statement`)}>
              <FileText className="h-4 w-4" /> Customer Statement
            </Button>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle>Contact information</CardTitle>
                </CardHeader>
                <CardContent>
                  <dl className="grid grid-cols-2 gap-4">
                    <Field label="Email" value={customer.email} />
                    <Field label="Phone" value={customer.phone} />
                    <Field label="Address" value={customer.address} />
                    <Field label="City" value={customer.city} />
                    <Field label="State" value={customer.state} />
                    <Field label="Country" value={customer.country} />
                  </dl>
                  {customer.notes && (
                    <div className="mt-4 border-t border-gray-100 pt-4 dark:border-gray-800">
                      <dt className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">
                        Notes
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-300">
                        {customer.notes}
                      </dd>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="flex flex-col gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Total spending</CardTitle>
                </CardHeader>
                <CardContent>
                  {summary.isLoading ? <Skeleton className="h-9 w-32" /> : summary.isError ? <Button size="sm" variant="outline" onClick={() => summary.refetch()}>Retry</Button> : <><p className="text-2xl font-semibold text-gray-900 dark:text-gray-100">{formatMoney(summary.data!.total_paid, summary.data!.currency)}</p><p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Completed payments across {summary.data!.total_orders} active orders</p></>}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Outstanding balance</CardTitle>
                </CardHeader>
                <CardContent>
                  {summary.isLoading ? <Skeleton className="h-9 w-32" /> : summary.isError ? <span className="text-sm text-red-600">Unavailable</span> : <p className="text-2xl font-semibold text-gray-900 dark:text-gray-100">{formatMoney(summary.data!.outstanding_balance, summary.data!.currency)}</p>}
                </CardContent>
              </Card>
            </div>
          </div>

          <div className="mt-6">
            <Card><CardHeader><CardTitle>Purchase history</CardTitle></CardHeader>
              {orders.isLoading ? <div className="p-5"><Skeleton className="h-32" /></div> : orders.isError ? <EmptyState icon={Receipt} title="Could not load orders" description="Try loading this customer's orders again." action={<Button variant="outline" onClick={() => orders.refetch()}>Retry</Button>} /> : orders.data!.items.length === 0 ? <EmptyState icon={Receipt} title="No orders yet" description="Orders placed by this customer will appear here." /> : <><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800"><tr><th className="px-5 py-2.5">Order number</th><th className="px-5 py-2.5">Date</th><th className="px-5 py-2.5">Status</th><th className="px-5 py-2.5">Payment status</th><th className="px-5 py-2.5 text-right">Total</th></tr></thead><tbody className="divide-y divide-gray-100 dark:divide-gray-800">{orders.data!.items.map((order) => <tr key={order.id}><td className="px-5 py-3"><Link className="font-medium text-brand-600 hover:text-brand-700" to={`/orders/${order.id}`}>{order.order_number}</Link></td><td className="whitespace-nowrap px-5 py-3 text-gray-600 dark:text-gray-300">{new Date(order.created_at).toLocaleDateString()}</td><td className="px-5 py-3"><Badge>{order.status.replaceAll("_", " ")}</Badge></td><td className="px-5 py-3"><Badge variant={order.payment_status === "PAID" ? "green" : "amber"}>{order.payment_status.replaceAll("_", " ")}</Badge></td><td className="whitespace-nowrap px-5 py-3 text-right text-gray-900 dark:text-gray-100">{formatMoney(order.total, summary.data?.currency ?? "USD")}</td></tr>)}</tbody></table></div><Pagination meta={orders.data!.meta} onPageChange={setOrderPage} itemLabel="orders" /></>}
            </Card>
          </div>
        </>
      ) : (
        <p className="mt-6 text-sm text-gray-500 dark:text-gray-400">Customer not found.</p>
      )}
    </div>
  );
}
