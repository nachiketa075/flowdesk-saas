import { describe, expect, it } from "vitest";

import { inventoryAdjustmentSchema } from "@/features/inventory/schemas";
import { orderSchema } from "@/features/orders/schemas";

describe("business form schemas", () => {
  it("coerces valid order amounts submitted by HTML inputs", () => {
    const result = orderSchema.parse({
      customer_id: "customer-1",
      items: [{
        product_id: "product-1",
        quantity: "2",
        unit_price: "49.95",
        discount: "5",
        tax: "9.99",
      }],
      discount: "0",
      tax: "9.99",
      notes: "Deliver after 4pm",
    });

    expect(result.items[0].quantity).toBe(2);
    expect(result.items[0].unit_price).toBe(49.95);
    expect(result.tax).toBe(9.99);
  });

  it("rejects an order with no customer or line items", () => {
    const result = orderSchema.safeParse({
      customer_id: "",
      items: [],
      discount: 0,
      tax: 0,
      notes: "",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.customer_id).toContain("Select a customer");
      expect(result.error.flatten().fieldErrors.items).toContain("Add at least one item");
    }
  });

  it("rejects fractional and non-positive inventory quantities", () => {
    const base = {
      product_id: "product-1",
      type: "ADJUSTED",
      direction: "decrease",
      note: "Damaged stock",
    };

    expect(inventoryAdjustmentSchema.safeParse({ ...base, quantity: "1.5" }).success).toBe(false);
    expect(inventoryAdjustmentSchema.safeParse({ ...base, quantity: "0" }).success).toBe(false);
  });

  it("accepts a valid inventory adjustment", () => {
    const result = inventoryAdjustmentSchema.parse({
      product_id: "product-1",
      type: "RECEIVED",
      direction: "increase",
      quantity: "25",
      note: "Purchase order received",
    });

    expect(result.quantity).toBe(25);
  });
});
