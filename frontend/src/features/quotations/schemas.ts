import { z } from "zod";

export const quotationItemSchema = z.object({
  product_id: z.string().min(1, "Select a product"),
  quantity: z.coerce.number({ message: "Enter a valid number" }).int().min(1, "Must be at least 1"),
  unit_price: z.coerce.number({ message: "Enter a valid number" }).min(0, "Must be 0 or more"),
  discount: z.coerce.number({ message: "Enter a valid number" }).min(0, "Must be 0 or more"),
  tax: z.coerce.number({ message: "Enter a valid number" }).min(0, "Must be 0 or more"),
});

export const quotationSchema = z
  .object({
    customer_id: z.string().min(1, "Select a customer"),
    items: z.array(quotationItemSchema).min(1, "Add at least one item"),
    issue_date: z.string().min(1, "Issue date is required"),
    valid_until: z.string().min(1, "Validity date is required"),
    discount: z.coerce.number({ message: "Enter a valid number" }).min(0, "Must be 0 or more"),
    tax: z.coerce.number({ message: "Enter a valid number" }).min(0, "Must be 0 or more"),
    notes: z.string().max(2000).optional().or(z.literal("")),
  })
  .refine((data) => data.valid_until >= data.issue_date, {
    message: "Valid until must be on or after the issue date",
    path: ["valid_until"],
  });
export type QuotationFormValues = z.infer<typeof quotationSchema>;
