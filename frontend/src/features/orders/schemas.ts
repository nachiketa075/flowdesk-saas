import { z } from "zod";

export const orderItemSchema = z.object({
  product_id: z.string().min(1, "Select a product"),
  quantity: z.coerce.number({ message: "Enter a valid number" }).int().min(1, "Must be at least 1"),
  unit_price: z.coerce.number({ message: "Enter a valid number" }).min(0, "Must be 0 or more"),
  discount: z.coerce.number({ message: "Enter a valid number" }).min(0, "Must be 0 or more"),
  tax: z.coerce.number({ message: "Enter a valid number" }).min(0, "Must be 0 or more"),
});

export const orderSchema = z.object({
  customer_id: z.string().min(1, "Select a customer"),
  items: z.array(orderItemSchema).min(1, "Add at least one item"),
  discount: z.coerce.number({ message: "Enter a valid number" }).min(0, "Must be 0 or more"),
  tax: z.coerce.number({ message: "Enter a valid number" }).min(0, "Must be 0 or more"),
  notes: z.string().max(2000).optional().or(z.literal("")),
});
export type OrderFormValues = z.infer<typeof orderSchema>;
