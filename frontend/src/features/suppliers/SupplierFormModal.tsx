import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/utils/errors";
import { supplierSchema, type SupplierFormValues } from "./schemas";
import { useCreateSupplier, useUpdateSupplier } from "./hooks";
import type { Supplier } from "@/types/supplier";

interface SupplierFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  supplier?: Supplier | null;
}

const EMPTY_VALUES: SupplierFormValues = {
  name: "",
  company: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  country: "",
  tax_id: "",
  notes: "",
};

export function SupplierFormModal({ isOpen, onClose, supplier }: SupplierFormModalProps) {
  const isEdit = Boolean(supplier);
  const { success, error: toastError } = useToast();
  const createSupplier = useCreateSupplier();
  const updateSupplier = useUpdateSupplier();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SupplierFormValues>({ resolver: zodResolver(supplierSchema), defaultValues: EMPTY_VALUES });

  useEffect(() => {
    if (isOpen) {
      reset(
        supplier
          ? {
              name: supplier.name,
              company: supplier.company ?? "",
              email: supplier.email ?? "",
              phone: supplier.phone ?? "",
              address: supplier.address ?? "",
              city: supplier.city ?? "",
              state: supplier.state ?? "",
              country: supplier.country ?? "",
              tax_id: supplier.tax_id ?? "",
              notes: supplier.notes ?? "",
            }
          : EMPTY_VALUES,
      );
    }
  }, [isOpen, supplier, reset]);

  const onSubmit = async (values: SupplierFormValues) => {
    const payload = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, value === "" ? null : value]),
    ) as unknown as SupplierFormValues;

    try {
      if (isEdit && supplier) {
        await updateSupplier.mutateAsync({ id: supplier.id, payload });
        success("Supplier updated");
      } else {
        await createSupplier.mutateAsync(payload);
        success("Supplier created");
      }
      onClose();
    } catch (error) {
      toastError(isEdit ? "Could not update supplier" : "Could not create supplier", getErrorMessage(error));
    }
  };

  const isSubmitting = createSupplier.isPending || updateSupplier.isPending;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={isEdit ? "Edit supplier" : "New supplier"}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <div className="grid grid-cols-2 gap-4">
          <Input label="Name" error={errors.name?.message} {...register("name")} />
          <Input label="Company" error={errors.company?.message} {...register("company")} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input label="Email" type="email" error={errors.email?.message} {...register("email")} />
          <Input label="Phone" error={errors.phone?.message} {...register("phone")} />
        </div>
        <Input label="Address" error={errors.address?.message} {...register("address")} />
        <div className="grid grid-cols-3 gap-4">
          <Input label="City" error={errors.city?.message} {...register("city")} />
          <Input label="State" error={errors.state?.message} {...register("state")} />
          <Input label="Country" error={errors.country?.message} {...register("country")} />
        </div>
        <Input label="Tax ID" error={errors.tax_id?.message} {...register("tax_id")} />
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Notes</label>
          <textarea
            rows={3}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/40 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
            {...register("notes")}
          />
        </div>
        <div className="mt-2 flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            {isEdit ? "Save changes" : "Create supplier"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
