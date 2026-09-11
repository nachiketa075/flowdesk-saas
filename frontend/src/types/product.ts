export type ProductStatus = "ACTIVE" | "INACTIVE" | "DISCONTINUED";

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  category_id: string | null;
  category_name: string | null;
  supplier_id: string | null;
  supplier_name: string | null;
  cost_price: string;
  selling_price: string;
  current_stock: number;
  minimum_stock: number;
  unit: string;
  status: ProductStatus;
  is_low_stock: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductPayload {
  sku: string;
  name: string;
  description?: string | null;
  category_id?: string | null;
  supplier_id?: string | null;
  cost_price: string;
  selling_price: string;
  current_stock?: number;
  minimum_stock: number;
  unit: string;
  status: ProductStatus;
}
