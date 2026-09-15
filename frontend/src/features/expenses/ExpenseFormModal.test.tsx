import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ExpenseFormModal } from "./ExpenseFormModal";
import type { Expense } from "@/types/expense";

const createMock = vi.fn();
const updateMock = vi.fn();
const success = vi.fn();
const toastError = vi.fn();

vi.mock("./hooks", () => ({
  useCreateExpense: () => ({ mutateAsync: createMock, isPending: false }),
  useUpdateExpense: () => ({ mutateAsync: updateMock, isPending: false }),
}));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ success, error: toastError }) }));

const expense: Expense = {
  id: "expense-1",
  expense_number: "EXP-2026-000001",
  category: "RENT",
  description: "September office rent",
  amount: "1500.00",
  currency: "USD",
  expense_date: "2026-09-01",
  payment_method: "BANK_TRANSFER",
  reference_number: "REF-1001",
  notes: "Paid to landlord",
  created_at: "2026-09-01T10:00:00Z",
  updated_at: "2026-09-01T10:00:00Z",
};

describe("ExpenseFormModal", () => {
  beforeEach(() => {
    createMock.mockReset();
    updateMock.mockReset();
    success.mockReset();
    toastError.mockReset();
    createMock.mockResolvedValue({ id: "expense-2" });
    updateMock.mockResolvedValue({ id: "expense-1" });
  });

  it("creates an expense with the entered fields", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ExpenseFormModal isOpen onClose={onClose} />);

    await user.selectOptions(screen.getByLabelText("Category"), "SOFTWARE");
    await user.type(screen.getByLabelText("Description"), "Figma subscription");
    await user.clear(screen.getByLabelText("Amount"));
    await user.type(screen.getByLabelText("Amount"), "45");
    await user.selectOptions(screen.getByLabelText("Payment method"), "CARD");
    await user.click(screen.getByRole("button", { name: /create expense/i }));

    await waitFor(() => expect(createMock).toHaveBeenCalled());
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        category: "SOFTWARE",
        description: "Figma subscription",
        amount: "45",
        payment_method: "CARD",
      }),
    );
    expect(success).toHaveBeenCalledWith("Expense created");
    expect(onClose).toHaveBeenCalled();
  });

  it("rejects a zero or negative amount", async () => {
    const user = userEvent.setup();
    render(<ExpenseFormModal isOpen onClose={vi.fn()} />);

    await user.type(screen.getByLabelText("Description"), "Bad expense");
    await user.clear(screen.getByLabelText("Amount"));
    await user.type(screen.getByLabelText("Amount"), "0");
    await user.click(screen.getByRole("button", { name: /create expense/i }));

    expect(await screen.findByText(/must be greater than 0/i)).toBeInTheDocument();
    expect(createMock).not.toHaveBeenCalled();
  });

  it("prefills values for an existing expense and disables save when unchanged", () => {
    render(<ExpenseFormModal isOpen onClose={vi.fn()} expense={expense} />);

    expect(screen.getByDisplayValue("September office rent")).toBeInTheDocument();
    expect(screen.getByDisplayValue("1500")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Paid to landlord")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /save changes/i })).toBeDisabled();
  });

  it("submits only the changed fields on edit", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ExpenseFormModal isOpen onClose={onClose} expense={expense} />);

    await user.clear(screen.getByLabelText("Amount"));
    await user.type(screen.getByLabelText("Amount"), "1600");
    expect(screen.getByRole("button", { name: /save changes/i })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => expect(updateMock).toHaveBeenCalledWith({ id: "expense-1", payload: { amount: "1600" } }));
    expect(success).toHaveBeenCalledWith("Expense updated");
    expect(onClose).toHaveBeenCalled();
  });

  it("shows a toast and keeps the modal open when the request fails", async () => {
    createMock.mockRejectedValue(new Error("Server error"));
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ExpenseFormModal isOpen onClose={onClose} />);

    await user.type(screen.getByLabelText("Description"), "Will fail");
    await user.clear(screen.getByLabelText("Amount"));
    await user.type(screen.getByLabelText("Amount"), "10");
    await user.click(screen.getByRole("button", { name: /create expense/i }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Could not create expense", "Server error"));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("cancels without submitting", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ExpenseFormModal isOpen onClose={onClose} />);

    await user.click(screen.getByRole("button", { name: /cancel/i }));
    expect(onClose).toHaveBeenCalled();
    expect(createMock).not.toHaveBeenCalled();
  });
});
