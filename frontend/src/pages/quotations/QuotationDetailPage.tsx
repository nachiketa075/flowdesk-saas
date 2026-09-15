import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRightLeft, Download, Pencil } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { QuotationFormModal } from "@/features/quotations/QuotationFormModal";
import { useConvertQuotationToOrder, useQuotation, useUpdateQuotationStatus } from "@/features/quotations/hooks";
import { downloadQuotationPdf } from "@/api/quotations";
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

const NEXT_STATUS: Partial<Record<QuotationStatus, { status: QuotationStatus; label: string; danger?: boolean }[]>> = {
  DRAFT: [{ status: "SENT", label: "Mark as sent" }],
  SENT: [
    { status: "ACCEPTED", label: "Accept" },
    { status: "REJECTED", label: "Reject", danger: true },
    { status: "EXPIRED", label: "Mark expired" },
  ],
  ACCEPTED: [
    { status: "REJECTED", label: "Reject", danger: true },
    { status: "EXPIRED", label: "Mark expired" },
  ],
};

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-gray-900 dark:text-gray-100">{value}</dd>
    </div>
  );
}

export function QuotationDetailPage() {
  const { quotationId } = useParams<{ quotationId: string }>();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const { success, error: toastError } = useToast();
  const { data: quotation, isLoading, isError, error, refetch } = useQuotation(quotationId);
  const updateStatus = useUpdateQuotationStatus();
  const convertToOrder = useConvertQuotationToOrder();

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<{ status: QuotationStatus; label: string } | null>(null);
  const [isConvertOpen, setIsConvertOpen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const canUpdate = hasPermission("quotations:update");
  const canConvert = hasPermission("quotations:convert");

  const handleStatusChange = async () => {
    if (!quotation || !pendingStatus) return;
    try {
      await updateStatus.mutateAsync({ id: quotation.id, status: pendingStatus.status });
      success("Quotation updated", `Status changed to ${pendingStatus.status}.`);
    } catch (err) {
      toastError("Could not update quotation", getErrorMessage(err));
    }
  };

  const handleConvert = async () => {
    if (!quotation) return;
    try {
      const order = await convertToOrder.mutateAsync(quotation.id);
      success("Converted to order", `${order.order_number} has been created.`);
      navigate(`/orders/${order.id}`);
    } catch (err) {
      toastError("Could not convert quotation", getErrorMessage(err));
    }
  };

  const handleDownloadPdf = async () => {
    if (!quotation) return;
    setIsDownloading(true);
    try {
      await downloadQuotationPdf(quotation.id, quotation.quotation_number);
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
        <p className="text-sm text-gray-500 dark:text-gray-400">Could not load quotation. {getErrorMessage(error)}</p>
        <Button variant="outline" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  if (!quotation) {
    return <p className="mt-6 text-sm text-gray-500 dark:text-gray-400">Quotation not found.</p>;
  }

  const nextActions = NEXT_STATUS[quotation.status] ?? [];

  return (
    <div>
      <Link
        to="/quotations"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
      >
        <ArrowLeft className="h-4 w-4" /> Back to quotations
      </Link>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{quotation.quotation_number}</h1>
          <Badge variant={STATUS_VARIANT[quotation.status]}>{quotation.status}</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleDownloadPdf} isLoading={isDownloading}>
            <Download className="h-4 w-4" /> Download PDF
          </Button>
          {quotation.status === "CONVERTED" && quotation.converted_order_id && (
            <Button variant="outline" onClick={() => navigate(`/orders/${quotation.converted_order_id}`)}>
              View order
            </Button>
          )}
          {quotation.status === "DRAFT" && canUpdate && (
            <Button variant="outline" onClick={() => setIsEditOpen(true)}>
              <Pencil className="h-4 w-4" /> Edit
            </Button>
          )}
          {quotation.status === "ACCEPTED" && canConvert && (
            <Button onClick={() => setIsConvertOpen(true)}>
              <ArrowRightLeft className="h-4 w-4" /> Convert to order
            </Button>
          )}
          {canUpdate &&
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
        {quotation.customer_name} &middot; issued {new Date(quotation.issue_date).toLocaleDateString()} &middot; valid
        until {new Date(quotation.valid_until).toLocaleDateString()}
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
                  {quotation.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-5 py-3">
                        <p className="font-medium text-gray-900 dark:text-gray-100">{item.product_name}</p>
                        <p className="text-xs text-gray-400">{item.sku}</p>
                      </td>
                      <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{item.quantity}</td>
                      <td className="px-5 py-3 text-gray-600 dark:text-gray-300">
                        {formatMoney(item.unit_price, quotation.currency)}
                      </td>
                      <td className="px-5 py-3 text-gray-600 dark:text-gray-300">
                        {formatMoney(item.discount, quotation.currency)}
                      </td>
                      <td className="px-5 py-3 text-gray-600 dark:text-gray-300">
                        {formatMoney(item.tax, quotation.currency)}
                      </td>
                      <td className="px-5 py-3 text-right font-medium text-gray-900 dark:text-gray-100">
                        {formatMoney(item.line_total, quotation.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-1.5 border-t border-gray-100 px-5 py-4 text-sm dark:border-gray-800">
              <div className="flex justify-between text-gray-500 dark:text-gray-400">
                <span>Subtotal</span>
                <span>{formatMoney(quotation.subtotal, quotation.currency)}</span>
              </div>
              <div className="flex justify-between text-gray-500 dark:text-gray-400">
                <span>Discount</span>
                <span>-{formatMoney(quotation.discount, quotation.currency)}</span>
              </div>
              <div className="flex justify-between text-gray-500 dark:text-gray-400">
                <span>Tax</span>
                <span>{formatMoney(quotation.tax, quotation.currency)}</span>
              </div>
              <div className="flex justify-between border-t border-gray-100 pt-1.5 text-base font-semibold text-gray-900 dark:border-gray-800 dark:text-gray-100">
                <span>Total</span>
                <span>{formatMoney(quotation.total, quotation.currency)}</span>
              </div>
            </div>
            {quotation.notes && (
              <div className="border-t border-gray-100 px-5 py-4 dark:border-gray-800">
                <dt className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">Notes</dt>
                <dd className="mt-1 text-sm text-gray-700 dark:text-gray-300">{quotation.notes}</dd>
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
                <Field label="Customer" value={quotation.customer_name} />
                <Field label="Issue date" value={new Date(quotation.issue_date).toLocaleDateString()} />
                <Field label="Valid until" value={new Date(quotation.valid_until).toLocaleDateString()} />
                <Field label="Created" value={new Date(quotation.created_at).toLocaleString()} />
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>

      <QuotationFormModal isOpen={isEditOpen} onClose={() => setIsEditOpen(false)} quotation={quotation} />

      <ConfirmDialog
        isOpen={pendingStatus !== null}
        onClose={() => setPendingStatus(null)}
        onConfirm={handleStatusChange}
        title={pendingStatus?.label ?? ""}
        description={`This will change the quotation status to ${pendingStatus?.status}.`}
        confirmLabel={pendingStatus?.label}
        danger={pendingStatus?.status === "REJECTED"}
      />
      <ConfirmDialog
        isOpen={isConvertOpen}
        onClose={() => setIsConvertOpen(false)}
        onConfirm={handleConvert}
        title="Convert this quotation to an order?"
        description="The quotation will become locked and a new order will be created."
        confirmLabel="Convert to order"
        danger={false}
      />
    </div>
  );
}
