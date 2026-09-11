import { z } from "zod";

export const productSchema = z.object({
  sku: z.string().min(1, "SKU is required").max(100),
  name: z.string().min(1, "Name is required").max(255),
  description: z.string().max(2000).optional().or(z.literal("")),
  category_id: z.string().optional().or(z.literal("")),
  supplier_id: z.string().optional().or(z.literal("")),
  cost_price: z.coerce.number({ message: "Enter a valid number" }).min(0, "Must be 0 or more"),
  selling_price: z.coerce.number({ message: "Enter a valid number" }).min(0, "Must be 0 or more"),
  current_stock: z.coerce.number({ message: "Enter a valid number" }).int().min(0, "Must be 0 or more"),
  minimum_stock: z.coerce.number({ message: "Enter a valid number" }).int().min(0, "Must be 0 or more"),
  unit: z.string().min(1, "Unit is required").max(30),
  status: z.enum(["ACTIVE", "INACTIVE", "DISCONTINUED"]),
});
export type ProductFormValues = z.infer<typeof productSchema>;
