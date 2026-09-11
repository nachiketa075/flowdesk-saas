import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useProducts } from "@/features/products/hooks";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/utils/errors";
import { inventoryAdjustmentSchema, type InventoryAdjustmentFormValues } from "./schemas";
import { useAdjustInventory } from "./hooks";
import type { Product } from "@/types/product";

interface InventoryAdjustmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  product?: Product | null;
}

const EMPTY_VALUES: InventoryAdjustmentFormValues = {
  product_id: "",
  type: "ADJUSTED",
  direction: "increase",
  quantity: 1,
  note: "",
};

export function InventoryAdjustmentModal({ isOpen, onClose, product }: InventoryAdjustmentModalProps) {
  const { success, error: toastError } = useToast();
  const { data: products } = useProducts({ page: 1, pageSize: 100 });
  const adjustInventory = useAdjustInventory();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InventoryAdjustmentFormValues>({
    resolver: zodResolver(inventoryAdjustmentSchema),
    defaultValues: EMPTY_VALUES,
  });

  useEffect(() => {
    if (isOpen) {
      reset(product ? { ...EMPTY_VALUES, product_id: product.id } : EMPTY_VALUES);
    }
  }, [isOpen, product, reset]);

  const onSubmit = async (values: InventoryAdjustmentFormValues) => {
    const quantity_delta = values.direction === "increase" ? values.quantity : -values.quantity;
    try {
      await adjustInventory.mutateAsync({
        product_id: values.product_id,
        type: values.type,
        quantity_delta,
        note: values.note || null,
      });
      success("Stock adjusted");
      onClose();
    } catch (error) {
      toastError("Could not adjust stock", getErrorMessage(error));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Adjust stock">
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <Select
          label="Product"
          disabled={Boolean(product)}
          error={errors.product_id?.message}
          {...register("product_id")}
        >
          <option value="">Select product</option>
          {products?.items.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.current_stock} {p.unit} in stock)
            </option>
          ))}
        </Select>

        <div className="grid grid-cols-2 gap-4">
          <Select label="Reason" {...register("type")}>
            <option value="RECEIVED">Stock received</option>
            <option value="ADJUSTED">Manual adjustment</option>
            <option value="RETURNED">Customer return</option>
          </Select>
          <Select label="Direction" {...register("direction")}>
            <option value="increase">Add stock</option>
            <option value="decrease">Remove stock</option>
          </Select>
        </div>

        <Input label="Quantity" type="number" error={errors.quantity?.message} {...register("quantity")} />

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Note</label>
          <textarea
            rows={2}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/40 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
            {...register("note")}
          />
        </div>

        <div className="mt-2 flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" isLoading={adjustInventory.isPending}>
            Save adjustment
          </Button>
        </div>
      </form>
    </Modal>
  );
}
