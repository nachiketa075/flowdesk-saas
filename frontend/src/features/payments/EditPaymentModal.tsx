import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/utils/errors";
import type { Payment, PaymentUpdatePayload } from "@/types/payment";
import { usePayment, useUpdatePayment } from "./hooks";
import { createPaymentEditSchema, type PaymentEditFormValues } from "./schemas";
import { getAllowedPaymentStatuses } from "./statusTransitions";

export function EditPaymentModal({ payment, isOpen, onClose }: { payment: Payment | null; isOpen: boolean; onClose: () => void }) {
  const detail = usePayment(isOpen ? payment?.id : undefined);
  const updatePayment = useUpdatePayment();
  const toast = useToast();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const current = detail.data ?? payment;
  const currentStatus = current?.status ?? "PENDING";
  const allowedStatuses = getAllowedPaymentStatuses(currentStatus);
  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm<PaymentEditFormValues>({
    resolver: zodResolver(createPaymentEditSchema(currentStatus)), defaultValues: { status: "PENDING", reference_number: "" },
  });

  useEffect(() => {
    if (current && isOpen) {
      reset({ status: current.status, reference_number: current.reference_number ?? "" });
      setSubmitError(null);
    }
  }, [current, isOpen, reset]);

  const close = () => { setSubmitError(null); onClose(); };
  const submit = async (values: PaymentEditFormValues) => {
    if (!current) return;
    const payload: PaymentUpdatePayload = {};
    if (values.status !== current.status) payload.status = values.status;
    if (values.reference_number !== (current.reference_number ?? "")) payload.reference_number = values.reference_number || null;
    try {
      await updatePayment.mutateAsync({ id: current.id, payload });
      toast.success("Payment updated");
      close();
    } catch (error) {
      const message = getErrorMessage(error);
      setSubmitError(message);
      toast.error("Could not update payment", message);
    }
  };

  return <Modal isOpen={isOpen} onClose={close} title="Edit payment" description={payment ? `${payment.order_number} · ${payment.customer_name}` : undefined}>
    <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
      <Select label="Status" error={errors.status?.message} {...register("status")}>
        {allowedStatuses.map((status) => <option key={status} value={status}>{status[0] + status.slice(1).toLowerCase()}</option>)}
      </Select>
      <Input label="Reference number" error={errors.reference_number?.message} {...register("reference_number")} />
      {detail.isError && <p role="status" className="text-sm text-amber-700 dark:text-amber-300">Latest payment details could not be loaded. Current row values are shown.</p>}
      {submitError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{submitError}</p>}
      <div className="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={close}>Cancel</Button>
        <Button type="submit" isLoading={updatePayment.isPending} disabled={!isDirty || updatePayment.isPending}>Save changes</Button>
      </div>
    </form>
  </Modal>;
}
