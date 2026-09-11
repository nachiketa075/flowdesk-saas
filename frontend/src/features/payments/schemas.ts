import { z } from "zod";

export const paymentSchema = z.object({
  order_id: z.string().min(1, "Select an order"),
  amount: z.coerce.number({ message: "Enter a valid number" }).gt(0, "Must be greater than 0"),
  method: z.enum(["CASH", "CARD", "BANK_TRANSFER", "CHEQUE", "ONLINE", "OTHER"]),
  reference_number: z.string().max(100).optional().or(z.literal("")),
});
export type PaymentFormValues = z.infer<typeof paymentSchema>;
