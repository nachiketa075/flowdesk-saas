export interface BusinessSettings {
  id: string;
  name: string;
  legal_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  tax_id: string | null;
  currency: string;
  allow_backorder: boolean;
  low_stock_notifications_enabled: boolean;
  default_tax_rate: number;
  created_at: string;
  updated_at: string;
}

export type BusinessSettingsUpdate = Partial<Pick<BusinessSettings,
  "name" | "legal_name" | "email" | "phone" | "address" | "city" | "state" |
  "country" | "tax_id" | "currency" | "allow_backorder" |
  "low_stock_notifications_enabled" | "default_tax_rate"
>>;
