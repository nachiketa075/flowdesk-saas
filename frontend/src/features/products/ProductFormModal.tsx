import { lazy, Suspense, useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useCategories } from "@/features/categories/hooks";
import { useAllSuppliers } from "@/features/suppliers/hooks";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/utils/errors";
import { ImportSection } from "./ImportSection";
import { productSchema, type ProductFormValues } from "./schemas";
import { useCreateProduct, useUpdateProduct } from "./hooks";
import type { Product } from "@/types/product";

// Only needed when the user actually opens an import flow, so keep them out
// of the main product-page bundle.
const SpreadsheetImportModal = lazy(() =>
  import("./SpreadsheetImportModal").then((m) => ({ default: m.SpreadsheetImportModal })),
);
const ReceiptImportModal = lazy(() =>
  import("./ReceiptImportModal").then((m) => ({ default: m.ReceiptImportModal })),
);

interface ProductFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  product?: Product | null;
}

const EMPTY_VALUES: ProductFormValues = {
  sku: "",
  name: "",
  description: "",
  category_id: "",
  supplier_id: "",
  cost_price: 0,
  selling_price: 0,
  current_stock: 0,
  minimum_stock: 0,
  unit: "unit",
  status: "ACTIVE",
};

export function ProductFormModal({ isOpen, onClose, product }: ProductFormModalProps) {
  const isEdit = Boolean(product);
  const [importFlow, setImportFlow] = useState<"spreadsheet" | "receipt" | null>(null);
  const { success, error: toastError } = useToast();
  const { data: categories } = useCategories();
  const { data: suppliers } = useAllSuppliers();
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProductFormValues>({ resolver: zodResolver(productSchema), defaultValues: EMPTY_VALUES });

  useEffect(() => {
    if (isOpen) {
      reset(
        product
          ? {
              sku: product.sku,
              name: product.name,
              description: product.description ?? "",
              category_id: product.category_id ?? "",
              supplier_id: product.supplier_id ?? "",
              cost_price: Number(product.cost_price),
              selling_price: Number(product.selling_price),
              current_stock: product.current_stock,
              minimum_stock: product.minimum_stock,
              unit: product.unit,
              status: product.status,
            }
          : EMPTY_VALUES,
      );
    }
  }, [isOpen, product, reset]);

  const onSubmit = async (values: ProductFormValues) => {
    const { current_stock, ...rest } = values;
    const payload = {
      ...rest,
      description: values.description || null,
      category_id: values.category_id || null,
      supplier_id: values.supplier_id || null,
      cost_price: String(values.cost_price),
      selling_price: String(values.selling_price),
      ...(isEdit ? {} : { current_stock }),
    };

    try {
      if (isEdit && product) {
        await updateProduct.mutateAsync({ id: product.id, payload });
        success("Product updated");
      } else {
        await createProduct.mutateAsync(payload as never);
        success("Product created");
      }
      onClose();
    } catch (error) {
      toastError(isEdit ? "Could not update product" : "Could not create product", getErrorMessage(error));
    }
  };

  const isSubmitting = createProduct.isPending || updateProduct.isPending;

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title={isEdit ? "Edit product" : "New product"} maxWidth="max-w-lg">
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
          <div className="grid grid-cols-2 gap-4 opacity-0 animate-field-group-in motion-reduce:animate-none motion-reduce:opacity-100">
            <Input label="SKU" error={errors.sku?.message} {...register("sku")} />
            <Input label="Name" error={errors.name?.message} {...register("name")} />
          </div>

          <div
            style={{ animationDelay: "30ms" }}
            className="flex flex-col gap-1.5 opacity-0 animate-field-group-in motion-reduce:animate-none motion-reduce:opacity-100"
          >
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Description</label>
            <textarea
              rows={2}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/40 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
              {...register("description")}
            />
          </div>

          <div
            style={{ animationDelay: "60ms" }}
            className="grid grid-cols-2 gap-4 opacity-0 animate-field-group-in motion-reduce:animate-none motion-reduce:opacity-100"
          >
            <Select label="Category" {...register("category_id")}>
              <option value="">No category</option>
              {categories?.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select label="Supplier" {...register("supplier_id")}>
              <option value="">No supplier</option>
              {suppliers?.items.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>

          <div
            style={{ animationDelay: "90ms" }}
            className="grid grid-cols-2 gap-4 opacity-0 animate-field-group-in motion-reduce:animate-none motion-reduce:opacity-100"
          >
            <Input
              label="Cost price"
              type="number"
              step="0.01"
              error={errors.cost_price?.message}
              {...register("cost_price")}
            />
            <Input
              label="Selling price"
              type="number"
              step="0.01"
              error={errors.selling_price?.message}
              {...register("selling_price")}
            />
          </div>

          <div
            style={{ animationDelay: "120ms" }}
            className="grid grid-cols-3 gap-4 opacity-0 animate-field-group-in motion-reduce:animate-none motion-reduce:opacity-100"
          >
            <Input
              label="Initial stock"
              type="number"
              disabled={isEdit}
              hint={isEdit ? "Adjust via Inventory" : undefined}
              error={errors.current_stock?.message}
              {...register("current_stock")}
            />
            <Input
              label="Minimum stock"
              type="number"
              error={errors.minimum_stock?.message}
              {...register("minimum_stock")}
            />
            <Input label="Unit" error={errors.unit?.message} {...register("unit")} />
          </div>

          <div
            style={{ animationDelay: "150ms" }}
            className="opacity-0 animate-field-group-in motion-reduce:animate-none motion-reduce:opacity-100"
          >
            <Select label="Status" {...register("status")}>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="DISCONTINUED">Discontinued</option>
            </Select>
          </div>

          {!isEdit && (
            <ImportSection
              delayMs={190}
              onImportSpreadsheet={() => setImportFlow("spreadsheet")}
              onImportReceipt={() => setImportFlow("receipt")}
            />
          )}

          <div className="sticky bottom-0 -mx-6 mt-2 flex justify-end gap-3 border-t border-gray-100 bg-white px-6 pb-1 pt-4 dark:border-gray-800 dark:bg-gray-900">
            <Button type="button" variant="outline" onClick={onClose} className="transition hover:border-gray-400">
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={isSubmitting}
              className="transition duration-150 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
            >
              {isEdit ? "Save changes" : "Create product"}
            </Button>
          </div>
        </form>
      </Modal>

      {importFlow && (
        <Suspense fallback={null}>
          {importFlow === "spreadsheet" ? (
            <SpreadsheetImportModal
              isOpen
              onClose={() => setImportFlow(null)}
              onImported={() => {
                setImportFlow(null);
                onClose();
              }}
            />
          ) : (
            <ReceiptImportModal
              isOpen
              onClose={() => setImportFlow(null)}
              onImported={() => {
                setImportFlow(null);
                onClose();
              }}
            />
          )}
        </Suspense>
      )}
    </>
  );
}
