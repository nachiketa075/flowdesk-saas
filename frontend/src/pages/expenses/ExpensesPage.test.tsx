import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ExpensesPage } from "./ExpensesPage";

const useExpensesMock = vi.fn();
const useExpenseSummaryMock = vi.fn();
const deleteMutateAsync = vi.fn();
const hasPermissionMock = vi.fn();
const success = vi.fn();
const toastError = vi.fn();

vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ hasPermission: hasPermissionMock }) }));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ success, error: toastError }) }));
vi.mock("@/features/expenses/hooks", () => ({
  useExpenses: (...args: unknown[]) => useExpensesMock(...args),
  useExpenseSummary: (...args: unknown[]) => useExpenseSummaryMock(...args),
  useDeleteExpense: () => ({ mutateAsync: deleteMutateAsync, isPending: false }),
}));
vi.mock("@/features/expenses/ExpenseFormModal", () => ({ ExpenseFormModal: () => null }));

const expense = {
  id: "expense-1",
  expense_number: "EXP-2026-000001",
  category: "RENT" as const,
  description: "September office rent",
  amount: "1500.00",
  currency: "USD",
  expense_date: "2026-09-01",
  payment_method: "BANK_TRANSFER" as const,
  reference_number: "REF-1001",
  notes: null,
  created_at: "2026-09-01T10:00:00Z",
  updated_at: "2026-09-01T10:00:00Z",
};

function renderPage(routerState?: { search?: string }) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: "/expenses", state: routerState }]}>
      <ExpensesPage />
    </MemoryRouter>,
  );
}

describe("ExpensesPage", () => {
  beforeEach(() => {
    useExpensesMock.mockReset();
    useExpenseSummaryMock.mockReset();
    deleteMutateAsync.mockReset();
    hasPermissionMock.mockReset();
    success.mockReset();
    toastError.mockReset();
    hasPermissionMock.mockReturnValue(true);
    useExpensesMock.mockReturnValue({
      data: { items: [expense], meta: { page: 1, page_size: 20, total: 1, total_pages: 1 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    useExpenseSummaryMock.mockReturnValue({
      data: { total_amount: "1500.00", count: 1, currency: "USD", by_category: [] },
      isLoading: false,
      isError: false,
    });
    deleteMutateAsync.mockResolvedValue(undefined);
  });

  it("renders the expense list with summary cards", () => {
    renderPage();

    const table = screen.getByRole("table");
    expect(within(table).getByText("September office rent")).toBeInTheDocument();
    expect(within(table).getByText("EXP-2026-000001")).toBeInTheDocument();
    expect(within(table).getByText("Rent")).toBeInTheDocument();
    expect(within(table).getByText("Bank Transfer")).toBeInTheDocument();
    expect(within(table).getByText("REF-1001")).toBeInTheDocument();
    expect(screen.getAllByText("$1,500.00").length).toBeGreaterThan(0);
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("shows the New expense button only when permitted", () => {
    const { rerender } = renderPage();
    expect(screen.getByRole("button", { name: /new expense/i })).toBeInTheDocument();

    hasPermissionMock.mockReturnValue(false);
    rerender(
      <MemoryRouter initialEntries={["/expenses"]}>
        <ExpensesPage />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("button", { name: /new expense/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^edit expense/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^delete expense/i })).not.toBeInTheDocument();
  });

  it("passes search and category filters to the query", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByPlaceholderText(/search by description/i), "rent");
    await waitFor(() => {
      expect(useExpensesMock.mock.calls.some(([params]) => params.search === "rent")).toBe(true);
    });

    await user.selectOptions(screen.getByRole("combobox"), "RENT");
    await waitFor(() => {
      const latest = useExpensesMock.mock.calls.at(-1)?.[0];
      expect(latest).toMatchObject({ page: 1, search: "rent", category: "RENT" });
    });
  });

  it("pre-fills the search box from router state carried by Global Search", () => {
    renderPage({ search: "EXP-2026-000001" });
    expect(screen.getByPlaceholderText(/search by description/i)).toHaveValue("EXP-2026-000001");
    expect(useExpensesMock).toHaveBeenCalledWith(expect.objectContaining({ search: "EXP-2026-000001" }));
  });

  it("shows a loading skeleton while fetching", () => {
    useExpensesMock.mockReturnValue({ data: undefined, isLoading: true, isError: false, refetch: vi.fn() });
    const { container } = renderPage();
    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("shows a useful empty state when there are no expenses", () => {
    useExpensesMock.mockReturnValue({
      data: { items: [], meta: { page: 1, page_size: 20, total: 0, total_pages: 0 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage();
    expect(screen.getByText("No expenses yet")).toBeInTheDocument();
  });

  it("shows an error state with a retry action", async () => {
    const refetch = vi.fn();
    useExpensesMock.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: new Error("Network down"), refetch });
    const user = userEvent.setup();
    renderPage();

    expect(screen.getByText(/could not load expenses/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(refetch).toHaveBeenCalled();
  });

  it("shows the summary total and count", () => {
    renderPage();
    expect(screen.getByText("Total expenses")).toBeInTheDocument();
    expect(screen.getByText("Expense count")).toBeInTheDocument();
  });

  it("shows summary as unavailable on summary error without breaking the list", () => {
    useExpenseSummaryMock.mockReturnValue({ data: undefined, isLoading: false, isError: true });
    renderPage();
    expect(screen.getAllByText("Unavailable")).toHaveLength(2);
    expect(screen.getByText("September office rent")).toBeInTheDocument();
  });

  it("deletes an expense after confirmation", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /delete expense exp-2026-000001/i }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /^delete$/i }));

    await waitFor(() => expect(deleteMutateAsync).toHaveBeenCalledWith("expense-1"));
    expect(success).toHaveBeenCalledWith("Expense deleted");
  });
});
