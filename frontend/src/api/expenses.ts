import { apiClient } from "./client";
import type { ApiSuccess, PaginationMeta } from "@/types/api";
import type { Expense, ExpenseCategory, ExpensePayload, ExpenseSummary } from "@/types/expense";

export interface ListExpensesParams {
  page: number;
  pageSize?: number;
  search?: string;
  category?: ExpenseCategory;
  dateFrom?: string;
  dateTo?: string;
}

export async function listExpenses(params: ListExpensesParams): Promise<{ items: Expense[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<Expense[]>>("/expenses", {
    params: {
      page: params.page,
      page_size: params.pageSize ?? 20,
      search: params.search || undefined,
      category: params.category || undefined,
      date_from: params.dateFrom || undefined,
      date_to: params.dateTo || undefined,
    },
  });
  return { items: data.data, meta: data.meta! };
}

export interface ExpenseSummaryParams {
  category?: ExpenseCategory;
  dateFrom?: string;
  dateTo?: string;
}

export async function getExpenseSummary(params: ExpenseSummaryParams): Promise<ExpenseSummary> {
  const { data } = await apiClient.get<ApiSuccess<ExpenseSummary>>("/expenses/summary", {
    params: {
      category: params.category || undefined,
      date_from: params.dateFrom || undefined,
      date_to: params.dateTo || undefined,
    },
  });
  return data.data;
}

export async function getExpense(id: string): Promise<Expense> {
  const { data } = await apiClient.get<ApiSuccess<Expense>>(`/expenses/${id}`);
  return data.data;
}

export async function createExpense(payload: ExpensePayload): Promise<Expense> {
  const { data } = await apiClient.post<ApiSuccess<Expense>>("/expenses", payload);
  return data.data;
}

export async function updateExpense(id: string, payload: Partial<ExpensePayload>): Promise<Expense> {
  const { data } = await apiClient.patch<ApiSuccess<Expense>>(`/expenses/${id}`, payload);
  return data.data;
}

export async function deleteExpense(id: string): Promise<void> {
  await apiClient.delete(`/expenses/${id}`);
}
