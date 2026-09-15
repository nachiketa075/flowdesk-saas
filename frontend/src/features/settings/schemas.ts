import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max, `Must be ${max} characters or fewer`);

export const businessSettingsSchema = z.object({
  name: z.string().trim().min(2, "Business name must be at least 2 characters").max(255),
  legal_name: optionalText(255),
  email: z.string().trim().email("Enter a valid email address").or(z.literal("")),
  phone: optionalText(50),
  address: optionalText(500),
  city: optionalText(120),
  state: optionalText(120),
  country: optionalText(120),
  postal_code: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a valid 6-digit Indian PIN code").or(z.literal("")),
  tax_id: optionalText(100),
  currency: z.string().trim().length(3, "Use a 3-letter ISO currency code").regex(/^[A-Za-z]{3}$/, "Use letters only").transform((value) => value.toUpperCase()),
  default_tax_rate: z.number({ message: "Enter a valid tax rate" }).min(0, "Tax rate cannot be negative"),
  allow_backorder: z.boolean(),
  low_stock_notifications_enabled: z.boolean(),
});

export type BusinessSettingsFormValues = z.input<typeof businessSettingsSchema>;
export type ValidBusinessSettingsFormValues = z.output<typeof businessSettingsSchema>;
