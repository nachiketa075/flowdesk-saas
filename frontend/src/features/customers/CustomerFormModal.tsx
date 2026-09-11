import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/utils/errors";
import { customerSchema, type CustomerFormValues } from "./schemas";
import { useCreateCustomer, useUpdateCustomer } from "./hooks";
import type { Customer } from "@/types/customer";

interface CustomerFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer?: Customer | null;
}

const EMPTY_VALUES: CustomerFormValues = {
  name: "",
  email: "",
  phone: "",
  company: "",
  address: "",
  city: "",
  state: "",
  country: "",
  notes: "",
};

export function CustomerFormModal({ isOpen, onClose, customer }: CustomerFormModalProps) {
  const isEdit = Boolean(customer);
  const { success, error: toastError } = useToast();
  const createCustomer = useCreateCustomer();
  const updateCustomer = useUpdateCustomer();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CustomerFormValues>({ resolver: zodResolver(customerSchema), defaultValues: EMPTY_VALUES });

  useEffect(() => {
    if (isOpen) {
      reset(
        customer
          ? {
              name: customer.name,
              email: customer.email ?? "",
              phone: customer.phone ?? "",
              company: customer.company ?? "",
              address: customer.address ?? "",
              city: customer.city ?? "",
              state: customer.state ?? "",
              country: customer.country ?? "",
              notes: customer.notes ?? "",
            }
          : EMPTY_VALUES,
      );
    }
  }, [isOpen, customer, reset]);

  const onSubmit = async (values: CustomerFormValues) => {
    const payload = {
      ...values,
      email: values.email || null,
      phone: values.phone || null,
      company: values.company || null,
      address: values.address || null,
      city: values.city || null,
      state: values.state || null,
      country: values.country || null,
      notes: values.notes || null,
    };

    try {
      if (isEdit && customer) {
        await updateCustomer.mutateAsync({ id: customer.id, payload });
        success("Customer updated");
      } else {
        await createCustomer.mutateAsync(payload);
        success("Customer created");
      }
      onClose();
    } catch (error) {
      toastError(isEdit ? "Could not update customer" : "Could not create customer", getErrorMessage(error));
    }
  };

  const isSubmitting = createCustomer.isPending || updateCustomer.isPending;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={isEdit ? "Edit customer" : "New customer"}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <Input label="Name" error={errors.name?.message} {...register("name")} />
        <div className="grid grid-cols-2 gap-4">
          <Input label="Email" type="email" error={errors.email?.message} {...register("email")} />
          <Input label="Phone" error={errors.phone?.message} {...register("phone")} />
        </div>
        <Input label="Company" error={errors.company?.message} {...register("company")} />
        <Input label="Address" error={errors.address?.message} {...register("address")} />
        <div className="grid grid-cols-3 gap-4">
          <Input label="City" error={errors.city?.message} {...register("city")} />
          <Input label="State" error={errors.state?.message} {...register("state")} />
          <Input label="Country" error={errors.country?.message} {...register("country")} />
        </div>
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
            {isEdit ? "Save changes" : "Create customer"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
