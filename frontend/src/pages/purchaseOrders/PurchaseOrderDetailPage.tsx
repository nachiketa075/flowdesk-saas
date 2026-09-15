import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, PackageCheck, Pencil, XCircle } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { downloadPurchaseOrderPdf } from "@/api/purchaseOrders";
import { PurchaseOrderFormModal } from "@/features/purchaseOrders/PurchaseOrderFormModal";
import { ReceiveGoodsModal } from "@/features/purchaseOrders/ReceiveGoodsModal";
import { useCancelPurchaseOrder, useMarkPurchaseOrderOrdered, usePurchaseOrder } from "@/features/purchaseOrders/hooks";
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

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-gray-900 dark:text-gray-100">{value}</dd>
    </div>
  );
}

export function PurchaseOrderDetailPage() {
  const { purchaseOrderId } = useParams<{ purchaseOrderId: string }>();
  const { hasPermission } = useAuth();
  const { success, error: toastError } = useToast();
  const { data: po, isLoading, isError, error, refetch } = usePurchaseOrder(purchaseOrderId);
  const markOrdered = useMarkPurchaseOrderOrdered();
  const cancelPurchaseOrder = useCancelPurchaseOrder();

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isReceiveOpen, setIsReceiveOpen] = useState(false);
  const [isMarkOrderedOpen, setIsMarkOrderedOpen] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const canUpdate = hasPermission("purchase_orders:update");
  const canReceive = hasPermission("purchase_orders:receive");
  const canCancel = hasPermission("purchase_orders:cancel");

  const handleMarkOrdered = async () => {
    if (!po) return;
    try {
      await markOrdered.mutateAsync(po.id);
      success("Purchase order marked as ordered");
    } catch (err) {
      toastError("Could not mark as ordered", getErrorMessage(err));
    }
  };

  const handleCancel = async () => {
    if (!po) return;
    try {
      await cancelPurchaseOrder.mutateAsync(po.id);
      success("Purchase order cancelled");
    } catch (err) {
      toastError("Could not cancel purchase order", getErrorMessage(err));
    }
  };

  const handleDownloadPdf = async () => {
    if (!po) return;
    setIsDownloading(true);
    try {
      await downloadPurchaseOrderPdf(po.id, po.purchase_order_number);
    } catch (err) {
      toastError("Could not download PDF", getErrorMessage(err));
    } finally {
      setIsDownloading(false);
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
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Could not load purchase order. {getErrorMessage(error)}
        </p>
        <Button variant="outline" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  if (!po) {
    return <p className="mt-6 text-sm text-gray-500 dark:text-gray-400">Purchase order not found.</p>;
  }

  const canEditNow = po.status === "DRAFT" && canUpdate;
  const canMarkOrderedNow = po.status === "DRAFT" && canUpdate;
  const canReceiveNow = (po.status === "ORDERED" || po.status === "PARTIALLY_RECEIVED") && canReceive;
  const canCancelNow = (po.status === "DRAFT" || po.status === "ORDERED") && canCancel;

  return (
    <div>
      <Link
        to="/purchase-orders"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
      >
        <ArrowLeft className="h-4 w-4" /> Back to purchase orders
      </Link>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{po.purchase_order_number}</h1>
          <Badge variant={STATUS_VARIANT[po.status]}>{po.status.replace("_", " ")}</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleDownloadPdf} isLoading={isDownloading}>
            <Download className="h-4 w-4" /> Download PDF
          </Button>
          {canEditNow && (
            <Button variant="outline" onClick={() => setIsEditOpen(true)}>
              <Pencil className="h-4 w-4" /> Edit
            </Button>
          )}
          {canMarkOrderedNow && <Button onClick={() => setIsMarkOrderedOpen(true)}>Mark as ordered</Button>}
          {canReceiveNow && (
            <Button onClick={() => setIsReceiveOpen(true)}>
              <PackageCheck className="h-4 w-4" /> Receive goods
            </Button>
          )}
          {canCancelNow && (
            <Button variant="danger" onClick={() => setIsCancelOpen(true)}>
              <XCircle className="h-4 w-4" /> Cancel
            </Button>
          )}
        </div>
      </div>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {po.supplier_name} &middot; ordered {new Date(po.order_date).toLocaleDateString()}
        {po.expected_delivery_date && <> &middot; expected {new Date(po.expected_delivery_date).toLocaleDateString()}</>}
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
                    <th className="px-5 py-3 font-medium">Ordered</th>
                    <th className="px-5 py-3 font-medium">Received</th>
                    <th className="px-5 py-3 font-medium">Unit cost</th>
                    <th className="px-5 py-3 text-right font-medium">Line total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {po.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-5 py-3">
                        <p className="font-medium text-gray-900 dark:text-gray-100">{item.product_name}</p>
                        <p className="text-xs text-gray-400">{item.sku}</p>
                      </td>
                      <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{item.quantity_ordered}</td>
                      <td className="px-5 py-3 text-gray-600 dark:text-gray-300">
                        {item.quantity_received}
                        {item.quantity_received > 0 && item.quantity_received < item.quantity_ordered && (
                          <span className="ml-1 text-xs text-amber-600 dark:text-amber-400">(partial)</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-gray-600 dark:text-gray-300">
                        {formatMoney(item.unit_cost, po.currency)}
                      </td>
                      <td className="px-5 py-3 text-right font-medium text-gray-900 dark:text-gray-100">
                        {formatMoney(item.line_total, po.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-1.5 border-t border-gray-100 px-5 py-4 text-sm dark:border-gray-800">
              <div className="flex justify-between text-gray-500 dark:text-gray-400">
                <span>Subtotal</span>
                <span>{formatMoney(po.subtotal, po.currency)}</span>
              </div>
              <div className="flex justify-between text-gray-500 dark:text-gray-400">
                <span>Discount</span>
                <span>-{formatMoney(po.discount, po.currency)}</span>
              </div>
              <div className="flex justify-between text-gray-500 dark:text-gray-400">
                <span>Tax</span>
                <span>{formatMoney(po.tax, po.currency)}</span>
              </div>
              <div className="flex justify-between border-t border-gray-100 pt-1.5 text-base font-semibold text-gray-900 dark:border-gray-800 dark:text-gray-100">
                <span>Total</span>
                <span>{formatMoney(po.total, po.currency)}</span>
              </div>
            </div>
            {po.notes && (
              <div className="border-t border-gray-100 px-5 py-4 dark:border-gray-800">
                <dt className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">Notes</dt>
                <dd className="mt-1 text-sm text-gray-700 dark:text-gray-300">{po.notes}</dd>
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
                <Field label="Supplier" value={po.supplier_name} />
                <Field label="Order date" value={new Date(po.order_date).toLocaleDateString()} />
                <Field
                  label="Expected delivery"
                  value={po.expected_delivery_date ? new Date(po.expected_delivery_date).toLocaleDateString() : "—"}
                />
                <Field label="Created" value={new Date(po.created_at).toLocaleString()} />
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>

      <PurchaseOrderFormModal isOpen={isEditOpen} onClose={() => setIsEditOpen(false)} purchaseOrder={po} />
      <ReceiveGoodsModal isOpen={isReceiveOpen} onClose={() => setIsReceiveOpen(false)} purchaseOrder={po} />

      <ConfirmDialog
        isOpen={isMarkOrderedOpen}
        onClose={() => setIsMarkOrderedOpen(false)}
        onConfirm={handleMarkOrdered}
        title="Mark as ordered?"
        description="This confirms the purchase order has been issued to the supplier. It can no longer be edited after this."
        confirmLabel="Mark as ordered"
        danger={false}
      />
      <ConfirmDialog
        isOpen={isCancelOpen}
        onClose={() => setIsCancelOpen(false)}
        onConfirm={handleCancel}
        title="Cancel this purchase order?"
        description="This cannot be undone."
        confirmLabel="Cancel purchase order"
        danger
      />
    </div>
  );
}
