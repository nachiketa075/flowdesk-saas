import { Mail } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/context/ToastContext";
import { formatMoney } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errors";
import { useSendInvoiceEmail } from "./hooks";
import type { Invoice } from "@/types/invoice";

interface SendInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
}

export function SendInvoiceModal({ isOpen, onClose, invoice }: SendInvoiceModalProps) {
  const { success, error: toastError } = useToast();
  const sendInvoiceEmail = useSendInvoiceEmail();

  const handleSend = async () => {
    if (!invoice) return;
    try {
      await sendInvoiceEmail.mutateAsync(invoice.id);
      success("Invoice sent successfully.");
    } catch (err) {
      toastError("Could not send invoice", getErrorMessage(err));
    } finally {
      // Close either way, matching Issue/Cancel elsewhere on this page: the
      // toast carries the outcome, and re-opening (Send Invoice is never
      // marked sent on failure) is how the user retries.
      onClose();
    }
  };

  if (!invoice) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Send invoice">
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">
            Send invoice to
          </p>
          <p className="mt-1 text-sm font-medium text-gray-900 dark:text-gray-100">{invoice.customer_email}</p>
        </div>

        <dl className="grid grid-cols-2 gap-4 rounded-lg bg-gray-50 px-4 py-3 text-sm dark:bg-gray-800/50">
          <div>
            <dt className="text-xs text-gray-500 dark:text-gray-400">Invoice</dt>
            <dd className="font-medium text-gray-900 dark:text-gray-100">{invoice.invoice_number}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500 dark:text-gray-400">Total</dt>
            <dd className="font-medium text-gray-900 dark:text-gray-100">
              {formatMoney(invoice.total, invoice.currency)}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="text-xs text-gray-500 dark:text-gray-400">Due date</dt>
            <dd className="font-medium text-gray-900 dark:text-gray-100">
              {new Date(`${invoice.due_date}T00:00:00`).toLocaleDateString()}
            </dd>
          </div>
        </dl>

        <div className="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={sendInvoiceEmail.isPending}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSend} isLoading={sendInvoiceEmail.isPending}>
            <Mail className="h-4 w-4" /> Send Invoice
          </Button>
        </div>
      </div>
    </Modal>
  );
}
