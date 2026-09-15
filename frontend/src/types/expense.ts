import type { PaymentMethod } from "./payment";

export type ExpenseCategory =
  | "RENT"
  | "UTILITIES"
  | "SALARIES"
  | "TRAVEL"
  | "OFFICE_SUPPLIES"
  | "MARKETING"
  | "SOFTWARE"
  | "MAINTENANCE"
  | "TAXES_FEES"
  | "OTHER";

export interface Expense {
  id: string;
  expense_number: string;
  category: ExpenseCategory;
  description: string;
  amount: string;
  currency: string;
  expense_date: string;
  payment_method: PaymentMethod;
  reference_number: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExpensePayload {
  category: ExpenseCategory;
  description: string;
  amount: string;
  expense_date: string;
  payment_method: PaymentMethod;
  reference_number?: string | null;
  notes?: string | null;
}

export interface ExpenseCategoryBreakdown {
  category: ExpenseCategory;
  total_amount: string;
  count: number;
}

export interface ExpenseSummary {
  total_amount: string;
  count: number;
  currency: string;
  by_category: ExpenseCategoryBreakdown[];
}
