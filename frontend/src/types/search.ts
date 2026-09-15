export type SearchResultType =
  | "customer"
  | "product"
  | "order"
  | "invoice"
  | "supplier"
  | "quotation"
  | "expense"
  | "purchase_order";

export interface SearchResultItem {
  id: string;
  type: SearchResultType;
  label: string;
  secondary: string | null;
  amount: string | null;
  currency: string | null;
}

export interface SearchResponse {
  customers: SearchResultItem[];
  products: SearchResultItem[];
  orders: SearchResultItem[];
  invoices: SearchResultItem[];
  suppliers: SearchResultItem[];
  quotations: SearchResultItem[];
  expenses: SearchResultItem[];
  purchase_orders: SearchResultItem[];
}
