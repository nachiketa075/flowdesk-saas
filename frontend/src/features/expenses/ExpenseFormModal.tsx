import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/utils/errors";
import type { Expense, ExpensePayload } from "@/types/expense";
import { useCreateExpense, useUpdateExpense } from "./hooks";
import { EXPENSE_CATEGORIES, EXPENSE_PAYMENT_METHODS, expenseSchema, formatEnumLabel, type ExpenseFormValues } from "./schemas";

interface ExpenseFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  expense?: Expense | null;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function emptyValues(): ExpenseFormValues {
  return {
    category: "OTHER",
    description: "",
    amount: 0,
    expense_date: todayIso(),
    payment_method: "CASH",
    reference_number: "",
    notes: "",
  };
}

function valuesFromExpense(expense: Expense): ExpenseFormValues {
  return {
    category: expense.category,
    description: expense.description,
    amount: Number(expense.amount),
    expense_date: expense.expense_date,
    payment_method: expense.payment_method,
    reference_number: expense.reference_number ?? "",
    notes: expense.notes ?? "",
  };
}

export function ExpenseFormModal({ isOpen, onClose, expense }: ExpenseFormModalProps) {
  const isEdit = Boolean(expense);
  const { success, error: toastError } = useToast();
  const createExpense = useCreateExpense();
  const updateExpense = useUpdateExpense();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ExpenseFormValues>({ resolver: zodResolver(expenseSchema), defaultValues: emptyValues() });

  useEffect(() => {
    if (isOpen) {
      reset(expense ? valuesFromExpense(expense) : emptyValues());
    }
  }, [isOpen, expense, reset]);

  const onSubmit = async (values: ExpenseFormValues) => {
    try {
      if (isEdit && expense) {
        const original = valuesFromExpense(expense);
        const payload: Partial<ExpensePayload> = {};
        if (values.category !== original.category) payload.category = values.category;
        if (values.description !== original.description) payload.description = values.description;
        if (values.amount !== original.amount) payload.amount = String(values.amount);
        if (values.expense_date !== original.expense_date) payload.expense_date = values.expense_date;
        if (values.payment_method !== original.payment_method) payload.payment_method = values.payment_method;
        if (values.reference_number !== original.reference_number) {
          payload.reference_number = values.reference_number || null;
        }
        if (values.notes !== original.notes) payload.notes = values.notes || null;

        await updateExpense.mutateAsync({ id: expense.id, payload });
        success("Expense updated");
      } else {
        await createExpense.mutateAsync({
          category: values.category,
          description: values.description,
          amount: String(values.amount),
          expense_date: values.expense_date,
          payment_method: values.payment_method,
          reference_number: values.reference_number || null,
          notes: values.notes || null,
        });
        success("Expense created");
      }
      onClose();
    } catch (error) {
      toastError(isEdit ? "Could not update expense" : "Could not create expense", getErrorMessage(error));
    }
  };

  const isSubmitting = createExpense.isPending || updateExpense.isPending;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={isEdit ? "Edit expense" : "New expense"}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <div className="grid grid-cols-2 gap-4">
          <Select label="Category" error={errors.category?.message} {...register("category")}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {formatEnumLabel(c)}
              </option>
            ))}
          </Select>
          <Input label="Amount" type="number" step="0.01" error={errors.amount?.message} {...register("amount")} />
        </div>

        <Input label="Description" error={errors.description?.message} {...register("description")} />

        <div className="grid grid-cols-2 gap-4">
          <Input label="Expense date" type="date" error={errors.expense_date?.message} {...register("expense_date")} />
          <Select label="Payment method" error={errors.payment_method?.message} {...register("payment_method")}>
            {EXPENSE_PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {formatEnumLabel(m)}
              </option>
            ))}
          </Select>
        </div>

        <Input
          label="Reference number"
          error={errors.reference_number?.message}
          {...register("reference_number")}
        />

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Notes</label>
          <textarea
            rows={2}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/40 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
            {...register("notes")}
          />
        </div>

        <div className="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isSubmitting} disabled={(isEdit && !isDirty) || isSubmitting}>
            {isEdit ? "Save changes" : "Create expense"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
