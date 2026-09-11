import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/utils/errors";
import type { Invoice } from "@/types/invoice";
import { useUpdateInvoice } from "./hooks";

interface InvoiceEditModalProps {
  invoice: Invoice;
  isOpen: boolean;
  onClose: () => void;
}

export function InvoiceEditModal({ invoice, isOpen, onClose }: InvoiceEditModalProps) {
  const [invoiceDate, setInvoiceDate] = useState(invoice.invoice_date);
  const [dueDate, setDueDate] = useState(invoice.due_date);
  const [notes, setNotes] = useState(invoice.notes ?? "");
  const [dateError, setDateError] = useState("");
  const updateInvoice = useUpdateInvoice();
  const { success, error } = useToast();

  useEffect(() => {
    if (isOpen) {
      setInvoiceDate(invoice.invoice_date);
      setDueDate(invoice.due_date);
      setNotes(invoice.notes ?? "");
      setDateError("");
    }
  }, [invoice, isOpen]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (dueDate < invoiceDate) {
      setDateError("Due date must be on or after the invoice date");
      return;
    }
    try {
      await updateInvoice.mutateAsync({
        id: invoice.id,
        payload: { invoice_date: invoiceDate, due_date: dueDate, notes: notes || null },
      });
      success("Invoice updated");
      onClose();
    } catch (reason) {
      error("Could not update invoice", getErrorMessage(reason));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Edit draft invoice" description="Update dates and customer-facing notes before issuing.">
      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Invoice date" type="date" value={invoiceDate} onChange={(event) => setInvoiceDate(event.target.value)} required />
          <Input label="Due date" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} error={dateError} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="invoice-notes" className="text-sm font-medium text-gray-700 dark:text-gray-300">Notes</label>
          <textarea
            id="invoice-notes"
            rows={4}
            maxLength={2000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/40 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
          />
        </div>
        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" isLoading={updateInvoice.isPending}>Save changes</Button>
        </div>
      </form>
    </Modal>
  );
}
