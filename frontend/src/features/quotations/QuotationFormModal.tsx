import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useAuth } from "@/context/AuthContext";
import { useAllCustomers } from "@/features/customers/hooks";
import { useProducts } from "@/features/products/hooks";
import { useToast } from "@/context/ToastContext";
import { formatMoney } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errors";
import { quotationSchema, type QuotationFormValues } from "./schemas";
import { useCreateQuotation, useUpdateQuotation } from "./hooks";
import type { Quotation } from "@/types/quotation";

interface QuotationFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  quotation?: Quotation | null;
}

const EMPTY_ITEM = { product_id: "", quantity: 1, unit_price: 0, discount: 0, tax: 0 };

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function defaultValidUntil() {
  const date = new Date();
  date.setDate(date.getDate() + 14);
  return date.toISOString().slice(0, 10);
}

function emptyValues(): QuotationFormValues {
  return {
    customer_id: "",
    items: [EMPTY_ITEM],
    issue_date: todayIso(),
    valid_until: defaultValidUntil(),
    discount: 0,
    tax: 0,
    notes: "",
  };
}

export function QuotationFormModal({ isOpen, onClose, quotation }: QuotationFormModalProps) {
  const isEdit = Boolean(quotation);
  const { success, error: toastError } = useToast();
  const { user } = useAuth();
  const currency = user?.business_currency ?? "USD";
  const { data: customers } = useAllCustomers();
  const { data: products } = useProducts({ page: 1, pageSize: 100, status: "ACTIVE" });
  const createQuotation = useCreateQuotation();
  const updateQuotation = useUpdateQuotation();

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<QuotationFormValues>({ resolver: zodResolver(quotationSchema), defaultValues: emptyValues() });

  const { fields, append, remove } = useFieldArray({ control, name: "items" });

  useEffect(() => {
    if (isOpen) {
      reset(
        quotation
          ? {
              customer_id: quotation.customer_id,
              items: quotation.items.map((item) => ({
                product_id: item.product_id ?? "",
                quantity: item.quantity,
                unit_price: Number(item.unit_price),
                discount: Number(item.discount),
                tax: Number(item.tax),
              })),
              issue_date: quotation.issue_date,
              valid_until: quotation.valid_until,
              discount: Number(quotation.discount),
              tax: Number(quotation.tax),
              notes: quotation.notes ?? "",
            }
          : emptyValues(),
      );
    }
  }, [isOpen, quotation, reset]);

  const items = watch("items");

  const handleProductChange = (index: number, productId: string) => {
    const product = products?.items.find((p) => p.id === productId);
    if (product) {
      setValue(`items.${index}.unit_price`, Number(product.selling_price));
    }
  };

  const onSubmit = async (values: QuotationFormValues) => {
    const payload = {
      customer_id: values.customer_id,
      items: values.items.map((item) => ({
        product_id: item.product_id,
        quantity: item.quantity,
        unit_price: String(item.unit_price),
        discount: String(item.discount),
        tax: String(item.tax),
      })),
      issue_date: values.issue_date,
      valid_until: values.valid_until,
      discount: String(values.discount),
      tax: String(values.tax),
      notes: values.notes || null,
    };

    try {
      if (isEdit && quotation) {
        await updateQuotation.mutateAsync({ id: quotation.id, payload });
        success("Quotation updated");
      } else {
        await createQuotation.mutateAsync(payload);
        success("Quotation created");
      }
      onClose();
    } catch (error) {
      toastError(isEdit ? "Could not update quotation" : "Could not create quotation", getErrorMessage(error));
    }
  };

  const isSubmitting = createQuotation.isPending || updateQuotation.isPending;
  const subtotal = (items ?? []).reduce(
    (sum, item) => sum + (Number(item.unit_price) || 0) * (Number(item.quantity) || 0),
    0,
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={isEdit ? "Edit quotation" : "New quotation"}>
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto pr-1"
        noValidate
      >
        <Select label="Customer" error={errors.customer_id?.message} {...register("customer_id")}>
          <option value="">Select a customer</option>
          {customers?.items.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>

        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Issue date"
            type="date"
            error={errors.issue_date?.message}
            {...register("issue_date")}
          />
          <Input
            label="Valid until"
            type="date"
            error={errors.valid_until?.message}
            {...register("valid_until")}
          />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Items</label>
            <Button type="button" variant="outline" size="sm" onClick={() => append(EMPTY_ITEM)}>
              <Plus className="h-3.5 w-3.5" /> Add item
            </Button>
          </div>
          {errors.items?.message && (
            <p className="mb-2 text-xs font-medium text-red-600 dark:text-red-400">{errors.items.message}</p>
          )}
          <div className="flex flex-col gap-3">
            {fields.map((field, index) => (
              <div
                key={field.id}
                className="grid grid-cols-12 items-end gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-800"
              >
                <div className="col-span-5">
                  <Select
                    label={index === 0 ? "Product" : undefined}
                    error={errors.items?.[index]?.product_id?.message}
                    {...register(`items.${index}.product_id`, {
                      onChange: (e) => handleProductChange(index, e.target.value),
                    })}
                  >
                    <option value="">Select product</option>
                    {products?.items.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.current_stock} {p.unit} in stock)
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-2">
                  <Input
                    label={index === 0 ? "Qty" : undefined}
                    type="number"
                    error={errors.items?.[index]?.quantity?.message}
                    {...register(`items.${index}.quantity`)}
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    label={index === 0 ? "Unit price" : undefined}
                    type="number"
                    step="0.01"
                    error={errors.items?.[index]?.unit_price?.message}
                    {...register(`items.${index}.unit_price`)}
                  />
                </div>
                <div className="col-span-2 flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={fields.length === 1}
                    onClick={() => remove(index)}
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Quotation discount"
            type="number"
            step="0.01"
            error={errors.discount?.message}
            {...register("discount")}
          />
          <Input
            label="Quotation tax"
            type="number"
            step="0.01"
            error={errors.tax?.message}
            {...register("tax")}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Notes</label>
          <textarea
            rows={2}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/40 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
            {...register("notes")}
          />
        </div>

        <div className="flex items-center justify-between rounded-lg bg-gray-50 px-4 py-3 text-sm dark:bg-gray-800/50">
          <span className="text-gray-500 dark:text-gray-400">Items subtotal</span>
          <span className="font-semibold text-gray-900 dark:text-gray-100">{formatMoney(subtotal, currency)}</span>
        </div>

        <div className="mt-2 flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            {isEdit ? "Save changes" : "Create quotation"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
