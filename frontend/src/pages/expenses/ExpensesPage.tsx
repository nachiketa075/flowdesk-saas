import { useState } from "react";
import { useLocation } from "react-router-dom";
import { Pencil, Plus, Receipt, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { Select } from "@/components/ui/Select";
import { Skeleton, TableSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { ExpenseFormModal } from "@/features/expenses/ExpenseFormModal";
import { useDeleteExpense, useExpenseSummary, useExpenses } from "@/features/expenses/hooks";
import { EXPENSE_CATEGORIES, formatEnumLabel } from "@/features/expenses/schemas";
import { formatMoney } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errors";
import type { Expense, ExpenseCategory } from "@/types/expense";

export function ExpensesPage() {
  const { hasPermission } = useAuth();
  const { success, error: toastError } = useToast();
  const location = useLocation();
  // Global Search has no expense detail page, so it links here and carries
  // the matched expense number via router state to pre-fill this search box
  // instead -- the same result the user picked is then right at the top.
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(() => (location.state as { search?: string } | null)?.search ?? "");
  const [category, setCategory] = useState<ExpenseCategory | "">("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null);

  const canCreate = hasPermission("expenses:create");
  const canUpdate = hasPermission("expenses:update");
  const canDelete = hasPermission("expenses:delete");

  const filterParams = { search, category: category || undefined, dateFrom: dateFrom || undefined, dateTo: dateTo || undefined };
  const { data, isLoading, isError, error, refetch } = useExpenses({ page, ...filterParams });
  const summary = useExpenseSummary(filterParams);
  const deleteExpense = useDeleteExpense();

  const resetToFirstPage = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  const handleDelete = async () => {
    if (!deletingExpense) return;
    try {
      await deleteExpense.mutateAsync(deletingExpense.id);
      success("Expense deleted");
    } catch (err) {
      toastError("Could not delete expense", getErrorMessage(err));
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Expenses</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Track and categorize business expenses.</p>
        </div>
        {canCreate && (
          <Button onClick={() => setIsCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New expense
          </Button>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Card>
          <CardContent>
            <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Total expenses
            </p>
            {summary.isLoading ? (
              <Skeleton className="mt-2 h-8 w-32" />
            ) : summary.isError ? (
              <p className="mt-2 text-sm text-red-600 dark:text-red-400">Unavailable</p>
            ) : (
              <p className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-100">
                {formatMoney(summary.data?.total_amount ?? 0, summary.data?.currency ?? "USD")}
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Expense count
            </p>
            {summary.isLoading ? (
              <Skeleton className="mt-2 h-8 w-16" />
            ) : summary.isError ? (
              <p className="mt-2 text-sm text-red-600 dark:text-red-400">Unavailable</p>
            ) : (
              <p className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-100">{summary.data?.count ?? 0}</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 flex flex-wrap items-end gap-3">
        <SearchInput
          value={search}
          onChange={resetToFirstPage(setSearch)}
          placeholder="Search by description or reference..."
        />
        <Select
          className="h-10 w-44"
          value={category}
          onChange={(e) => resetToFirstPage(setCategory)(e.target.value as ExpenseCategory | "")}
        >
          <option value="">All categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {formatEnumLabel(c)}
            </option>
          ))}
        </Select>
        <Input
          label="From"
          type="date"
          className="h-10 w-40"
          value={dateFrom}
          onChange={(e) => resetToFirstPage(setDateFrom)(e.target.value)}
        />
        <Input
          label="To"
          type="date"
          className="h-10 w-40"
          value={dateTo}
          onChange={(e) => resetToFirstPage(setDateTo)(e.target.value)}
        />
      </div>

      <Card className="mt-4 overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={6} cols={7} />
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Could not load expenses. {getErrorMessage(error)}
            </p>
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title={search || category || dateFrom || dateTo ? "No matching expenses" : "No expenses yet"}
            description={
              search || category || dateFrom || dateTo
                ? "Try adjusting your filters."
                : "Record your first expense to start tracking spending."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-5 py-3 font-medium">Category</th>
                  <th className="px-5 py-3 font-medium">Description</th>
                  <th className="px-5 py-3 font-medium">Payment method</th>
                  <th className="px-5 py-3 font-medium">Reference</th>
                  <th className="px-5 py-3 font-medium">Amount</th>
                  {(canUpdate || canDelete) && <th className="px-5 py-3"><span className="sr-only">Actions</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.items.map((expense) => (
                  <tr key={expense.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="px-5 py-3 text-gray-500 dark:text-gray-400">
                      {new Date(expense.expense_date).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant="gray">{formatEnumLabel(expense.category)}</Badge>
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-medium text-gray-900 dark:text-gray-100">{expense.description}</p>
                      <p className="text-xs text-gray-400">{expense.expense_number}</p>
                    </td>
                    <td className="px-5 py-3 text-gray-600 dark:text-gray-300">
                      {formatEnumLabel(expense.payment_method)}
                    </td>
                    <td className="px-5 py-3 text-gray-500 dark:text-gray-400">{expense.reference_number ?? "—"}</td>
                    <td className="px-5 py-3 font-medium text-gray-900 dark:text-gray-100">
                      {formatMoney(expense.amount, expense.currency)}
                    </td>
                    {(canUpdate || canDelete) && (
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-3">
                          {canUpdate && (
                            <button
                              onClick={() => setEditingExpense(expense)}
                              aria-label={`Edit expense ${expense.expense_number}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"
                            >
                              <Pencil className="h-3.5 w-3.5" /> Edit
                            </button>
                          )}
                          {canDelete && (
                            <button
                              onClick={() => setDeletingExpense(expense)}
                              aria-label={`Delete expense ${expense.expense_number}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && <Pagination meta={data.meta} onPageChange={setPage} itemLabel="expenses" />}
      </Card>

      <ExpenseFormModal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} />
      <ExpenseFormModal
        isOpen={editingExpense !== null}
        onClose={() => setEditingExpense(null)}
        expense={editingExpense}
      />

      <ConfirmDialog
        isOpen={deletingExpense !== null}
        onClose={() => setDeletingExpense(null)}
        onConfirm={handleDelete}
        title="Delete this expense?"
        description={
          deletingExpense
            ? `${deletingExpense.expense_number} (${formatMoney(deletingExpense.amount, deletingExpense.currency)}) will be permanently deleted. This cannot be undone.`
            : ""
        }
        confirmLabel="Delete"
        danger
      />
    </div>
  );
}
