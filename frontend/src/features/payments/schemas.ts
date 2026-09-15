import { z } from "zod";
import type { PaymentRecordStatus } from "@/types/payment";
import { getAllowedPaymentStatuses, PAYMENT_RECORD_STATUSES } from "./statusTransitions";

export const paymentSchema = z.object({
  order_id: z.string().min(1, "Select an order"),
  amount: z.coerce.number({ message: "Enter a valid number" }).gt(0, "Must be greater than 0"),
  method: z.enum(["CASH", "CARD", "BANK_TRANSFER", "CHEQUE", "ONLINE", "OTHER"]),
  reference_number: z.string().max(100).optional().or(z.literal("")),
});
export type PaymentFormValues = z.infer<typeof paymentSchema>;

export function createPaymentEditSchema(currentStatus: PaymentRecordStatus) {
  return z.object({
    status: z.enum(PAYMENT_RECORD_STATUSES).refine(
      (status) => getAllowedPaymentStatuses(currentStatus).includes(status),
      "This status transition is not allowed",
    ),
    reference_number: z.string().max(100, "Must be 100 characters or fewer"),
  });
}

export type PaymentEditFormValues = z.infer<ReturnType<typeof createPaymentEditSchema>>;
