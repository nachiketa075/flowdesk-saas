import { z } from "zod";

export const EXPENSE_CATEGORIES = [
  "RENT",
  "UTILITIES",
  "SALARIES",
  "TRAVEL",
  "OFFICE_SUPPLIES",
  "MARKETING",
  "SOFTWARE",
  "MAINTENANCE",
  "TAXES_FEES",
  "OTHER",
] as const;

export const EXPENSE_PAYMENT_METHODS = ["CASH", "CARD", "BANK_TRANSFER", "CHEQUE", "ONLINE", "OTHER"] as const;

export const expenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES, { message: "Select a category" }),
  description: z.string().min(1, "Description is required").max(500),
  amount: z.coerce.number({ message: "Enter a valid amount" }).gt(0, "Must be greater than 0"),
  expense_date: z.string().min(1, "Date is required"),
  payment_method: z.enum(EXPENSE_PAYMENT_METHODS, { message: "Select a payment method" }),
  reference_number: z.string().max(100).optional().or(z.literal("")),
  notes: z.string().max(2000).optional().or(z.literal("")),
});
export type ExpenseFormValues = z.infer<typeof expenseSchema>;

export function formatEnumLabel(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}
