import { z } from "zod";

export const purchaseOrderItemSchema = z.object({
  product_id: z.string().min(1, "Select a product"),
  quantity_ordered: z.coerce.number({ message: "Enter a valid number" }).int().min(1, "Must be at least 1"),
  unit_cost: z.coerce.number({ message: "Enter a valid number" }).min(0, "Must be 0 or more"),
});

export const purchaseOrderSchema = z
  .object({
    supplier_id: z.string().min(1, "Select a supplier"),
    items: z.array(purchaseOrderItemSchema).min(1, "Add at least one item"),
    order_date: z.string().min(1, "Order date is required"),
    expected_delivery_date: z.string().optional().or(z.literal("")),
    discount: z.coerce.number({ message: "Enter a valid number" }).min(0, "Must be 0 or more"),
    tax: z.coerce.number({ message: "Enter a valid number" }).min(0, "Must be 0 or more"),
    notes: z.string().max(2000).optional().or(z.literal("")),
  })
  .refine((data) => !data.expected_delivery_date || data.expected_delivery_date >= data.order_date, {
    message: "Expected delivery must be on or after the order date",
    path: ["expected_delivery_date"],
  });
export type PurchaseOrderFormValues = z.infer<typeof purchaseOrderSchema>;
