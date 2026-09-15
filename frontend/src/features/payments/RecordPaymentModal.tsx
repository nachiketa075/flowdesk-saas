import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { formatMoney } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errors";
import { paymentSchema, type PaymentFormValues } from "./schemas";
import { useCreatePayment } from "./hooks";
import type { Order } from "@/types/order";

interface RecordPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order;
}

export function RecordPaymentModal({ isOpen, onClose, order }: RecordPaymentModalProps) {
  const { success, error: toastError } = useToast();
  const { user } = useAuth();
  const createPayment = useCreatePayment();
  const currency = user?.business_currency ?? "USD";

  const balanceDue = Number(order.total) - Number(order.amount_paid);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      order_id: order.id,
      amount: balanceDue > 0 ? balanceDue : 0,
      method: "CASH",
      reference_number: "",
    },
  });

  useEffect(() => {
    if (isOpen) {
      reset({
        order_id: order.id,
        amount: balanceDue > 0 ? balanceDue : 0,
        method: "CASH",
        reference_number: "",
      });
    }
  }, [isOpen, order.id, balanceDue, reset]);

  const onSubmit = async (values: PaymentFormValues) => {
    try {
      await createPayment.mutateAsync({
        order_id: values.order_id,
        amount: String(values.amount),
        method: values.method,
        reference_number: values.reference_number || null,
      });
      success("Payment recorded");
      onClose();
    } catch (error) {
      toastError("Could not record payment", getErrorMessage(error));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Record payment" description={`Balance due: ${formatMoney(balanceDue, currency)}`}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <Input label="Amount" type="number" step="0.01" error={errors.amount?.message} {...register("amount")} />
        <Select label="Method" error={errors.method?.message} {...register("method")}>
          <option value="CASH">Cash</option>
          <option value="CARD">Card</option>
          <option value="BANK_TRANSFER">Bank transfer</option>
          <option value="CHEQUE">Cheque</option>
          <option value="ONLINE">Online</option>
          <option value="OTHER">Other</option>
        </Select>
        <Input
          label="Reference number"
          error={errors.reference_number?.message}
          {...register("reference_number")}
        />

        <div className="mt-2 flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" isLoading={createPayment.isPending}>
            Record payment
          </Button>
        </div>
      </form>
    </Modal>
  );
}
