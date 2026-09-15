import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CreditCard, FileText, Pencil } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { OrderFormModal } from "@/features/orders/OrderFormModal";
import { useGenerateInvoice, useInvoices } from "@/features/invoices/hooks";
import { useConfirmOrder, useOrder, useUpdateOrderStatus } from "@/features/orders/hooks";
import { usePayments } from "@/features/payments/hooks";
import { RecordPaymentModal } from "@/features/payments/RecordPaymentModal";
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

const NEXT_STATUS: Partial<Record<OrderStatus, { status: OrderStatus; label: string; danger?: boolean }[]>> = {
  PENDING: [{ status: "CANCELLED", label: "Cancel order", danger: true }],
  CONFIRMED: [
    { status: "PROCESSING", label: "Mark processing" },
    { status: "CANCELLED", label: "Cancel order", danger: true },
  ],
  PROCESSING: [
    { status: "SHIPPED", label: "Mark shipped" },
    { status: "CANCELLED", label: "Cancel order", danger: true },
  ],
  SHIPPED: [{ status: "DELIVERED", label: "Mark delivered" }],
  DELIVERED: [{ status: "REFUNDED", label: "Refund order", danger: true }],
};

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-gray-900 dark:text-gray-100">{value}</dd>
    </div>
  );
}

export function OrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const { hasPermission, user } = useAuth();
  const currency = user?.business_currency ?? "USD";
  const { success, error: toastError } = useToast();
  const { data: order, isLoading, isError, error: orderError, refetch } = useOrder(orderId);
  const { data: payments } = usePayments({ page: 1, pageSize: 50, orderId });
  const confirmOrder = useConfirmOrder();
  const updateStatus = useUpdateOrderStatus();
  const canReadInvoices = hasPermission("invoices:read");
  const canCreateInvoice = hasPermission("invoices:create");
  const { data: linkedInvoices, isLoading: isInvoiceLoading } = useInvoices(
    { page: 1, pageSize: 1, orderId },
    canReadInvoices && Boolean(orderId),
  );
  const generateInvoice = useGenerateInvoice();

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<{ status: OrderStatus; label: string } | null>(null);
  const [isGenerateOpen, setIsGenerateOpen] = useState(false);

  const canUpdateStatus = hasPermission("orders:update_status");
  const canUpdate = hasPermission("orders:update");
  const canRecordPayment = hasPermission("payments:create");

  const handleConfirm = async () => {
    if (!order) return;
    try {
      await confirmOrder.mutateAsync(order.id);
      success("Order confirmed", "Inventory has been updated.");
    } catch (error) {
      toastError("Could not confirm order", getErrorMessage(error));
    }
  };

  const handleStatusChange = async () => {
    if (!order || !pendingStatus) return;
    try {
      await updateStatus.mutateAsync({ id: order.id, status: pendingStatus.status });
      success("Order updated", `Status changed to ${pendingStatus.status}.`);
    } catch (error) {
      toastError("Could not update order", getErrorMessage(error));
    }
  };

  const handleGenerateInvoice = async () => {
    if (!order) return;
    try {
      const invoice = await generateInvoice.mutateAsync(order.id);
      success("Draft invoice created", `${invoice.invoice_number} is ready to review.`);
      navigate(`/invoices/${invoice.id}`);
    } catch (error) {
      toastError("Could not generate invoice", getErrorMessage(error));
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
        <p className="text-sm text-gray-500 dark:text-gray-400">Could not load order. {getErrorMessage(orderError)}</p>
        <Button variant="outline" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  if (!order) {
    return <p className="mt-6 text-sm text-gray-500 dark:text-gray-400">Order not found.</p>;
  }

  const nextActions = NEXT_STATUS[order.status] ?? [];
  const balanceDue = Number(order.total) - Number(order.amount_paid);
  const linkedInvoice = linkedInvoices?.items[0];

  return (
      <div>
        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
        >
          <ArrowLeft className="h-4 w-4" /> Back to orders
        </Link>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{order.order_number}</h1>
            <Badge variant={STATUS_VARIANT[order.status]}>{order.status}</Badge>
            <Badge variant={PAYMENT_STATUS_VARIANT[order.payment_status]}>
              {order.payment_status.replace("_", " ")}
            </Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            {linkedInvoice && canReadInvoices && (
              <Button variant="outline" onClick={() => navigate(`/invoices/${linkedInvoice.id}`)}>
                <FileText className="h-4 w-4" /> View invoice
              </Button>
            )}
            {!isInvoiceLoading && !linkedInvoice && canCreateInvoice && !["CANCELLED", "REFUNDED"].includes(order.status) && (
              <Button variant="outline" onClick={() => setIsGenerateOpen(true)}>
                <FileText className="h-4 w-4" /> Generate invoice
              </Button>
            )}
            {order.status === "PENDING" && canUpdateStatus && (
              <Button onClick={handleConfirm} isLoading={confirmOrder.isPending}>
                Confirm order
              </Button>
            )}
            {order.status === "PENDING" && canUpdate && (
              <Button variant="outline" onClick={() => setIsEditOpen(true)}>
                <Pencil className="h-4 w-4" /> Edit
              </Button>
            )}
            {canRecordPayment && balanceDue > 0 && order.status !== "CANCELLED" && (
              <Button variant="outline" onClick={() => setIsPaymentOpen(true)}>
                <CreditCard className="h-4 w-4" /> Record payment
              </Button>
            )}
            {canUpdateStatus &&
              nextActions.map((action) => (
                <Button
                  key={action.status}
                  variant={action.danger ? "danger" : "secondary"}
                  onClick={() => setPendingStatus(action)}
                >
                  {action.label}
                </Button>
              ))}
          </div>
        </div>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {order.customer_name} &middot; placed {new Date(order.created_at).toLocaleString()}
        </p>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="flex flex-col gap-6 lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>Items</CardTitle>
              </CardHeader>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                    <tr>
                      <th className="px-5 py-3 font-medium">Product</th>
                      <th className="px-5 py-3 font-medium">Qty</th>
                      <th className="px-5 py-3 font-medium">Unit price</th>
                      <th className="px-5 py-3 font-medium">Discount</th>
                      <th className="px-5 py-3 font-medium">Tax</th>
                      <th className="px-5 py-3 text-right font-medium">Line total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {order.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-gray-900 dark:text-gray-100">{item.product_name}</p>
                          <p className="text-xs text-gray-400">{item.sku}</p>
                        </td>
                        <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{item.quantity}</td>
                        <td className="px-5 py-3 text-gray-600 dark:text-gray-300">
                          {formatMoney(item.unit_price, currency)}
                        </td>
                        <td className="px-5 py-3 text-gray-600 dark:text-gray-300">
                          {formatMoney(item.discount, currency)}
                        </td>
                        <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{formatMoney(item.tax, currency)}</td>
                        <td className="px-5 py-3 text-right font-medium text-gray-900 dark:text-gray-100">
                          {formatMoney(item.line_total, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-1.5 border-t border-gray-100 px-5 py-4 text-sm dark:border-gray-800">
                <div className="flex justify-between text-gray-500 dark:text-gray-400">
                  <span>Subtotal</span>
                  <span>{formatMoney(order.subtotal, currency)}</span>
                </div>
                <div className="flex justify-between text-gray-500 dark:text-gray-400">
                  <span>Discount</span>
                  <span>-{formatMoney(order.discount, currency)}</span>
                </div>
                <div className="flex justify-between text-gray-500 dark:text-gray-400">
                  <span>Tax</span>
                  <span>{formatMoney(order.tax, currency)}</span>
                </div>
                <div className="flex justify-between border-t border-gray-100 pt-1.5 text-base font-semibold text-gray-900 dark:border-gray-800 dark:text-gray-100">
                  <span>Total</span>
                  <span>{formatMoney(order.total, currency)}</span>
                </div>
              </div>
              {order.notes && (
                <div className="border-t border-gray-100 px-5 py-4 dark:border-gray-800">
                  <dt className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">
                    Notes
                  </dt>
                  <dd className="mt-1 text-sm text-gray-700 dark:text-gray-300">{order.notes}</dd>
                </div>
              )}
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Payments</CardTitle>
              </CardHeader>
              {!payments || payments.items.length === 0 ? (
                <CardContent>
                  <p className="text-sm text-gray-500 dark:text-gray-400">No payments recorded yet.</p>
                </CardContent>
              ) : (
                <div className="divide-y divide-gray-100 dark:divide-gray-800">
                  {payments.items.map((p) => (
                    <div key={p.id} className="flex items-center justify-between px-5 py-3 text-sm">
                      <div>
                        <p className="font-medium text-gray-900 dark:text-gray-100">{formatMoney(p.amount, currency)}</p>
                        <p className="text-xs text-gray-400">
                          {p.method.replace("_", " ")} &middot; {new Date(p.paid_at).toLocaleDateString()}
                          {p.reference_number ? ` · ${p.reference_number}` : ""}
                        </p>
                      </div>
                      <Badge variant={p.status === "COMPLETED" ? "green" : p.status === "FAILED" ? "red" : "amber"}>
                        {p.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="flex flex-col gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="flex flex-col gap-4">
                  <Field label="Customer" value={order.customer_name} />
                  <Field label="Amount paid" value={formatMoney(order.amount_paid, currency)} />
                  <Field label="Balance due" value={formatMoney(balanceDue, currency)} />
                  {order.confirmed_at && (
                    <Field label="Confirmed" value={new Date(order.confirmed_at).toLocaleString()} />
                  )}
                </dl>
              </CardContent>
            </Card>
          </div>
        </div>

        <OrderFormModal isOpen={isEditOpen} onClose={() => setIsEditOpen(false)} order={order} />
        <RecordPaymentModal isOpen={isPaymentOpen} onClose={() => setIsPaymentOpen(false)} order={order} />

        <ConfirmDialog
          isOpen={pendingStatus !== null}
          onClose={() => setPendingStatus(null)}
          onConfirm={handleStatusChange}
          title={pendingStatus?.label ?? ""}
          description={`This will change the order status to ${pendingStatus?.status}.`}
          confirmLabel={pendingStatus?.label}
          danger={pendingStatus?.status === "CANCELLED" || pendingStatus?.status === "REFUNDED"}
        />
        <ConfirmDialog
          isOpen={isGenerateOpen}
          onClose={() => setIsGenerateOpen(false)}
          onConfirm={handleGenerateInvoice}
          title="Generate invoice"
          description={`Create a draft invoice from ${order.order_number} using its current customer, items, and totals?`}
          confirmLabel="Generate invoice"
          danger={false}
        />
      </div>
  );
}
