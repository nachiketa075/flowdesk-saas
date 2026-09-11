import { z } from "zod";

export const inventoryAdjustmentSchema = z.object({
  product_id: z.string().min(1, "Select a product"),
  type: z.enum(["RECEIVED", "ADJUSTED", "RETURNED"]),
  direction: z.enum(["increase", "decrease"]),
  quantity: z.coerce.number({ message: "Enter a valid number" }).int().min(1, "Must be at least 1"),
  note: z.string().max(500).optional().or(z.literal("")),
});
export type InventoryAdjustmentFormValues = z.infer<typeof inventoryAdjustmentSchema>;
