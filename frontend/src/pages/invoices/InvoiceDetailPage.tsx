import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, Mail, Pencil } from "lucide-react";

import { downloadInvoicePdf } from "@/api/invoices";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { InvoiceEditModal } from "@/features/invoices/InvoiceEditModal";
import { SendInvoiceModal } from "@/features/invoices/SendInvoiceModal";
import { useCancelInvoice, useInvoice, useIssueInvoice } from "@/features/invoices/hooks";
import type { InvoiceStatus } from "@/types/invoice";
import { getErrorMessage } from "@/utils/errors";

// Statuses an invoice can be emailed from -- mirrors SENDABLE_STATUSES on the
// backend (DRAFT hasn't been committed to yet, CANCELLED shouldn't be sent).
const SENDABLE_STATUSES: InvoiceStatus[] = ["ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE"];

const STATUS_VARIANT: Record<InvoiceStatus, "gray" | "brand" | "green" | "red" | "amber"> = {
  DRAFT: "gray",
  ISSUED: "brand",
  PARTIALLY_PAID: "amber",
  PAID: "green",
  OVERDUE: "red",
  CANCELLED: "red",
};

function address(parts: Array<string | null>) {
  return parts.filter(Boolean).join(", ") || "—";
}

export function InvoiceDetailPage() {
  const { invoiceId } = useParams<{ invoiceId: string }>();
  const { data: invoice, isLoading, isError, error: invoiceError, refetch } = useInvoice(invoiceId);
  const { hasPermission } = useAuth();
  const toast = useToast();
  const issue = useIssueInvoice();
  const cancel = useCancelInvoice();
  const [dialog, setDialog] = useState<"issue" | "cancel" | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  if (isLoading) {
    return <div className="flex flex-col gap-3"><Skeleton className="h-8 w-64" /><Skeleton className="h-96 w-full" /></div>;
  }
  if (isError) {
    return (
      <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
        <p className="text-sm text-gray-500 dark:text-gray-400">Could not load invoice. {getErrorMessage(invoiceError)}</p>
        <Button variant="outline" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  if (!invoice) {
    return <p className="mt-6 text-sm text-gray-500 dark:text-gray-400">Invoice not found.</p>;
  }

  const formatMoney = (value: string) => new Intl.NumberFormat(undefined, { style: "currency", currency: invoice.currency }).format(Number(value));
  const handleAction = async () => {
    try {
      if (dialog === "issue") {
        await issue.mutateAsync(invoice.id);
        toast.success("Invoice issued");
      } else if (dialog === "cancel") {
        await cancel.mutateAsync(invoice.id);
        toast.success("Invoice cancelled");
      }
    } catch (reason) {
      toast.error(`Could not ${dialog ?? "update"} invoice`, getErrorMessage(reason));
    }
  };
  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      await downloadInvoicePdf(invoice.id, invoice.invoice_number);
    } catch (reason) {
      toast.error("Could not download invoice", getErrorMessage(reason));
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div>
      <Link to="/invoices" className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200">
        <ArrowLeft className="h-4 w-4" /> Back to invoices
      </Link>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{invoice.invoice_number}</h1>
          <Badge variant={STATUS_VARIANT[invoice.status]}>{invoice.status.replace("_", " ")}</Badge>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="outline" onClick={handleDownload} isLoading={isDownloading}><Download className="h-4 w-4" /> Download PDF</Button>
          {invoice.status === "DRAFT" && hasPermission("invoices:update") && (
            <Button variant="outline" onClick={() => setEditOpen(true)}><Pencil className="h-4 w-4" /> Edit</Button>
          )}
          {invoice.status === "DRAFT" && hasPermission("invoices:issue") && <Button onClick={() => setDialog("issue")}>Issue invoice</Button>}
          {SENDABLE_STATUSES.includes(invoice.status) && hasPermission("invoices:issue") && (
            <Button
              variant="outline"
              onClick={() => setSendOpen(true)}
              disabled={!invoice.customer_email}
              title={!invoice.customer_email ? "Customer does not have an email address on file" : undefined}
            >
              <Mail className="h-4 w-4" /> Send Invoice
            </Button>
          )}
          {!["PAID", "CANCELLED"].includes(invoice.status) && Number(invoice.amount_paid) === 0 && hasPermission("invoices:cancel") && (
            <Button variant="danger" onClick={() => setDialog("cancel")}>Cancel invoice</Button>
          )}
        </div>
      </div>
      {SENDABLE_STATUSES.includes(invoice.status) && hasPermission("invoices:issue") && !invoice.customer_email && (
        <p className="mt-2 text-xs text-amber-600 dark:text-amber-400 print:hidden">
          This customer has no email address on file, so the invoice can&apos;t be emailed.
        </p>
      )}

      <Card className="mt-6 overflow-hidden">
        <CardContent className="p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-6 border-b border-gray-100 pb-6 sm:flex-row dark:border-gray-800">
            <div>
              <p className="text-xl font-semibold text-gray-900 dark:text-gray-100">{invoice.business_legal_name || invoice.business_name}</p>
              <p className="mt-1 max-w-md text-sm text-gray-500 dark:text-gray-400">{address([invoice.business_address, invoice.business_city, invoice.business_state, invoice.business_country])}</p>
              {invoice.business_email && <p className="text-sm text-gray-500 dark:text-gray-400">{invoice.business_email}</p>}
              {invoice.business_tax_id && <p className="mt-1 text-xs text-gray-400">Tax ID: {invoice.business_tax_id}</p>}
            </div>
            <dl className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm sm:text-right">
              <dt className="text-gray-500">Invoice date</dt><dd className="font-medium text-gray-900 dark:text-gray-100">{new Date(`${invoice.invoice_date}T00:00:00`).toLocaleDateString()}</dd>
              <dt className="text-gray-500">Due date</dt><dd className="font-medium text-gray-900 dark:text-gray-100">{new Date(`${invoice.due_date}T00:00:00`).toLocaleDateString()}</dd>
              <dt className="text-gray-500">Order</dt><dd><Link className="font-medium text-brand-600 hover:underline dark:text-brand-400" to={`/orders/${invoice.order_id}`}>{invoice.order_number}</Link></dd>
            </dl>
          </div>

          <div className="py-6">
            <p className="text-xs font-medium uppercase tracking-wide text-gray-400">Bill to</p>
            <p className="mt-1 font-semibold text-gray-900 dark:text-gray-100">{invoice.customer_name}</p>
            {invoice.customer_company && <p className="text-sm text-gray-600 dark:text-gray-300">{invoice.customer_company}</p>}
            <p className="max-w-md text-sm text-gray-500 dark:text-gray-400">{address([invoice.customer_address, invoice.customer_city, invoice.customer_state, invoice.customer_country])}</p>
            {invoice.customer_email && <p className="text-sm text-gray-500 dark:text-gray-400">{invoice.customer_email}</p>}
          </div>

          <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                <tr>{["Description", "Quantity", "Unit price", "Discount", "Tax", "Amount"].map((heading) => <th key={heading} className="whitespace-nowrap px-4 py-3 font-medium last:text-right">{heading}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {invoice.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3"><p className="font-medium text-gray-900 dark:text-gray-100">{item.item_name}</p>{item.description && <p className="mt-0.5 text-xs text-gray-500">{item.description}</p>}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{item.quantity}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{formatMoney(item.unit_price)}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{formatMoney(item.discount)}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{formatMoney(item.tax)}</td>
                    <td className="px-4 py-3 text-right font-medium text-gray-900 dark:text-gray-100">{formatMoney(item.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-6 flex justify-end">
            <dl className="w-full max-w-sm space-y-2 text-sm">
              <div className="flex justify-between text-gray-500"><dt>Subtotal</dt><dd>{formatMoney(invoice.subtotal)}</dd></div>
              <div className="flex justify-between text-gray-500"><dt>Discount</dt><dd>-{formatMoney(invoice.discount)}</dd></div>
              <div className="flex justify-between text-gray-500"><dt>Tax</dt><dd>{formatMoney(invoice.tax)}</dd></div>
              <div className="flex justify-between border-t border-gray-200 pt-2 font-semibold text-gray-900 dark:border-gray-700 dark:text-gray-100"><dt>Total</dt><dd>{formatMoney(invoice.total)}</dd></div>
              <div className="flex justify-between text-gray-500"><dt>Paid</dt><dd>{formatMoney(invoice.amount_paid)}</dd></div>
              <div className="flex justify-between text-base font-semibold text-brand-700 dark:text-brand-400"><dt>Balance due</dt><dd>{formatMoney(invoice.balance_due)}</dd></div>
            </dl>
          </div>

          {invoice.notes && <div className="mt-6 border-t border-gray-100 pt-5 dark:border-gray-800"><p className="text-xs font-medium uppercase tracking-wide text-gray-400">Notes</p><p className="mt-1 whitespace-pre-wrap text-sm text-gray-600 dark:text-gray-300">{invoice.notes}</p></div>}
        </CardContent>
      </Card>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Payments</CardTitle></CardHeader>
          {invoice.payments.length === 0 ? <CardContent><p className="text-sm text-gray-500">No payments linked to this invoice.</p></CardContent> : (
            <div className="divide-y divide-gray-100 dark:divide-gray-800">{invoice.payments.map((payment) => (
              <div key={payment.id} className="flex items-center justify-between px-5 py-3 text-sm"><div><p className="font-medium text-gray-900 dark:text-gray-100">{formatMoney(payment.amount)}</p><p className="text-xs text-gray-400">{payment.method.replace("_", " ")} · {new Date(payment.paid_at).toLocaleDateString()}</p></div><Badge variant={payment.status === "COMPLETED" ? "green" : payment.status === "FAILED" ? "red" : "amber"}>{payment.status}</Badge></div>
            ))}</div>
          )}
        </Card>
        <Card>
          <CardHeader><CardTitle>Activity</CardTitle></CardHeader>
          <CardContent><dl className="space-y-3 text-sm"><div className="flex justify-between"><dt className="text-gray-500">Created</dt><dd>{new Date(invoice.created_at).toLocaleString()}</dd></div>{invoice.issued_at && <div className="flex justify-between"><dt className="text-gray-500">Issued</dt><dd>{new Date(invoice.issued_at).toLocaleString()}</dd></div>}{invoice.cancelled_at && <div className="flex justify-between"><dt className="text-gray-500">Cancelled</dt><dd>{new Date(invoice.cancelled_at).toLocaleString()}</dd></div>}<div className="flex justify-between"><dt className="text-gray-500">Last updated</dt><dd>{new Date(invoice.updated_at).toLocaleString()}</dd></div></dl></CardContent>
        </Card>
      </div>

      <InvoiceEditModal invoice={invoice} isOpen={editOpen} onClose={() => setEditOpen(false)} />
      <SendInvoiceModal invoice={invoice} isOpen={sendOpen} onClose={() => setSendOpen(false)} />
      <ConfirmDialog
        isOpen={dialog !== null}
        onClose={() => setDialog(null)}
        onConfirm={handleAction}
        title={dialog === "issue" ? "Issue invoice" : "Cancel invoice"}
        description={dialog === "issue" ? "The invoice will be locked and become payable." : "The invoice will be cancelled and can no longer be issued."}
        confirmLabel={dialog === "issue" ? "Issue invoice" : "Cancel invoice"}
        danger={dialog === "cancel"}
      />
    </div>
  );
}
