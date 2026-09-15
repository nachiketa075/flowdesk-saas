import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import * as expensesApi from "@/api/expenses";
import type { ExpensePayload } from "@/types/expense";

export function useExpenses(params: expensesApi.ListExpensesParams) {
  return useQuery({
    queryKey: ["expenses", params],
    queryFn: () => expensesApi.listExpenses(params),
    placeholderData: (prev) => prev,
  });
}

export function useExpenseSummary(params: expensesApi.ExpenseSummaryParams) {
  return useQuery({
    queryKey: ["expenses", "summary", params],
    queryFn: () => expensesApi.getExpenseSummary(params),
    placeholderData: (prev) => prev,
  });
}

export function useCreateExpense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: expensesApi.createExpense,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["expenses"] }),
  });
}

export function useUpdateExpense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<ExpensePayload> }) =>
      expensesApi.updateExpense(id, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["expenses"] }),
  });
}

export function useDeleteExpense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: expensesApi.deleteExpense,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["expenses"] }),
  });
}
