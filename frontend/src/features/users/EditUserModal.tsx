import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/utils/errors";
import type { BusinessUser } from "@/types/user";
import type { UpdateUserPayload } from "@/api/users";
import { useUpdateUser } from "./hooks";

const schema = z.object({
  full_name: z.string().trim().min(2, "Full name must be at least 2 characters").max(255),
  role: z.enum(["OWNER", "ADMIN", "MANAGER", "EMPLOYEE"]),
});
type FormValues = z.infer<typeof schema>;

export function EditUserModal({ user, isOpen, onClose }: { user: BusinessUser | null; isOpen: boolean; onClose: () => void }) {
  const updateUser = useUpdateUser();
  const toast = useToast();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm<FormValues>({
    resolver: zodResolver(schema), defaultValues: { full_name: "", role: "EMPLOYEE" },
  });

  useEffect(() => {
    if (user && isOpen) { reset({ full_name: user.full_name, role: user.role }); setSubmitError(null); }
  }, [user, isOpen, reset]);

  const close = () => { setSubmitError(null); onClose(); };
  const submit = async (values: FormValues) => {
    if (!user) return;
    const payload: UpdateUserPayload = {};
    if (values.full_name !== user.full_name) payload.full_name = values.full_name;
    if (values.role !== user.role) payload.role = values.role;
    try {
      await updateUser.mutateAsync({ userId: user.id, payload });
      toast.success("User updated", `${values.full_name}'s details have been saved.`);
      close();
    } catch (error) {
      const message = getErrorMessage(error);
      setSubmitError(message);
      toast.error("Could not update user", message);
    }
  };

  return <Modal isOpen={isOpen} onClose={close} title="Edit user" description={user?.email}>
    <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
      <Input label="Full name" error={errors.full_name?.message} {...register("full_name")} />
      <Select label="Role" error={errors.role?.message} {...register("role")}>
        <option value="OWNER">Owner</option><option value="ADMIN">Admin</option><option value="MANAGER">Manager</option><option value="EMPLOYEE">Employee</option>
      </Select>
      {submitError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{submitError}</p>}
      <div className="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={close}>Cancel</Button>
        <Button type="submit" isLoading={updateUser.isPending} disabled={!isDirty || updateUser.isPending}>Save changes</Button>
      </div>
    </form>
  </Modal>;
}
