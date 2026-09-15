import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useAuth } from "@/context/AuthContext";
import { useAllSuppliers } from "@/features/suppliers/hooks";
import { useProducts } from "@/features/products/hooks";
import { useToast } from "@/context/ToastContext";
import { formatMoney } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errors";
import { purchaseOrderSchema, type PurchaseOrderFormValues } from "./schemas";
import { useCreatePurchaseOrder, useUpdatePurchaseOrder } from "./hooks";
import type { PurchaseOrder } from "@/types/purchaseOrder";

interface PurchaseOrderFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  purchaseOrder?: PurchaseOrder | null;
}

const EMPTY_ITEM = { product_id: "", quantity_ordered: 1, unit_cost: 0 };

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function emptyValues(): PurchaseOrderFormValues {
  return {
    supplier_id: "",
    items: [EMPTY_ITEM],
    order_date: todayIso(),
    expected_delivery_date: "",
    discount: 0,
    tax: 0,
    notes: "",
  };
}

export function PurchaseOrderFormModal({ isOpen, onClose, purchaseOrder }: PurchaseOrderFormModalProps) {
  const isEdit = Boolean(purchaseOrder);
  const { success, error: toastError } = useToast();
  const { user } = useAuth();
  const currency = user?.business_currency ?? "USD";
  const { data: suppliers } = useAllSuppliers();
  const { data: products } = useProducts({ page: 1, pageSize: 100, status: "ACTIVE" });
  const createPurchaseOrder = useCreatePurchaseOrder();
  const updatePurchaseOrder = useUpdatePurchaseOrder();

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<PurchaseOrderFormValues>({ resolver: zodResolver(purchaseOrderSchema), defaultValues: emptyValues() });

  const { fields, append, remove } = useFieldArray({ control, name: "items" });

  useEffect(() => {
    if (isOpen) {
      reset(
        purchaseOrder
          ? {
              supplier_id: purchaseOrder.supplier_id,
              items: purchaseOrder.items.map((item) => ({
                product_id: item.product_id ?? "",
                quantity_ordered: item.quantity_ordered,
                unit_cost: Number(item.unit_cost),
              })),
              order_date: purchaseOrder.order_date,
              expected_delivery_date: purchaseOrder.expected_delivery_date ?? "",
              discount: Number(purchaseOrder.discount),
              tax: Number(purchaseOrder.tax),
              notes: purchaseOrder.notes ?? "",
            }
          : emptyValues(),
      );
    }
  }, [isOpen, purchaseOrder, reset]);

  const items = watch("items");

  const handleProductChange = (index: number, productId: string) => {
    const product = products?.items.find((p) => p.id === productId);
    if (product) {
      setValue(`items.${index}.unit_cost`, Number(product.cost_price));
    }
  };

  const onSubmit = async (values: PurchaseOrderFormValues) => {
    const payload = {
      supplier_id: values.supplier_id,
      items: values.items.map((item) => ({
        product_id: item.product_id,
        quantity_ordered: item.quantity_ordered,
        unit_cost: String(item.unit_cost),
      })),
      order_date: values.order_date,
      expected_delivery_date: values.expected_delivery_date || null,
      discount: String(values.discount),
      tax: String(values.tax),
      notes: values.notes || null,
    };

    try {
      if (isEdit && purchaseOrder) {
        await updatePurchaseOrder.mutateAsync({ id: purchaseOrder.id, payload });
        success("Purchase order updated");
      } else {
        await createPurchaseOrder.mutateAsync(payload);
        success("Purchase order created");
      }
      onClose();
    } catch (error) {
      toastError(
        isEdit ? "Could not update purchase order" : "Could not create purchase order",
        getErrorMessage(error),
      );
    }
  };

  const isSubmitting = createPurchaseOrder.isPending || updatePurchaseOrder.isPending;
  const subtotal = (items ?? []).reduce(
    (sum, item) => sum + (Number(item.unit_cost) || 0) * (Number(item.quantity_ordered) || 0),
    0,
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={isEdit ? "Edit purchase order" : "New purchase order"}>
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto pr-1"
        noValidate
      >
        <Select label="Supplier" error={errors.supplier_id?.message} {...register("supplier_id")}>
          <option value="">Select a supplier</option>
          {suppliers?.items.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>

        <div className="grid grid-cols-2 gap-4">
          <Input label="Order date" type="date" error={errors.order_date?.message} {...register("order_date")} />
          <Input
            label="Expected delivery"
            type="date"
            error={errors.expected_delivery_date?.message}
            {...register("expected_delivery_date")}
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
                    error={errors.items?.[index]?.quantity_ordered?.message}
                    {...register(`items.${index}.quantity_ordered`)}
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    label={index === 0 ? "Unit cost" : undefined}
                    type="number"
                    step="0.01"
                    error={errors.items?.[index]?.unit_cost?.message}
                    {...register(`items.${index}.unit_cost`)}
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
            label="Order discount"
            type="number"
            step="0.01"
            error={errors.discount?.message}
            {...register("discount")}
          />
          <Input label="Order tax" type="number" step="0.01" error={errors.tax?.message} {...register("tax")} />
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
            {isEdit ? "Save changes" : "Create purchase order"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
