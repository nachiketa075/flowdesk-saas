import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Copy } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/utils/errors";
import { useCreateUser } from "./hooks";
import type { CreatedUser } from "@/types/user";

const schema = z.object({
  full_name: z.string().min(2, "Full name must be at least 2 characters"),
  email: z.string().min(1, "Email is required").email("Enter a valid email address"),
  role: z.enum(["ADMIN", "MANAGER", "EMPLOYEE"]),
});
type FormValues = z.infer<typeof schema>;

interface CreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CreateUserModal({ isOpen, onClose }: CreateUserModalProps) {
  const { success, error: toastError } = useToast();
  const createUser = useCreateUser();
  const [createdUser, setCreatedUser] = useState<CreatedUser | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { role: "EMPLOYEE" } });

  const handleClose = () => {
    reset();
    setCreatedUser(null);
    onClose();
  };

  const onSubmit = async (values: FormValues) => {
    try {
      const user = await createUser.mutateAsync(values);
      setCreatedUser(user);
      success("User created", `${user.full_name} has been added.`);
    } catch (error) {
      toastError("Could not create user", getErrorMessage(error));
    }
  };

  if (createdUser) {
    return (
      <Modal isOpen={isOpen} onClose={handleClose} title="User created">
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Share this temporary password with <strong>{createdUser.full_name}</strong>. They&apos;ll be
          asked to change it on first login. It won&apos;t be shown again.
        </p>
        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 font-mono text-sm dark:border-gray-800 dark:bg-gray-800">
          <span>{createdUser.temporary_password}</span>
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(createdUser.temporary_password)}
            className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
            aria-label="Copy password"
          >
            <Copy className="h-4 w-4" />
          </button>
        </div>
        <Button className="mt-5 w-full" onClick={handleClose}>
          Done
        </Button>
      </Modal>
    );
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Add team member" description="Invite a new user to your business.">
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <Input label="Full name" error={errors.full_name?.message} {...register("full_name")} />
        <Input label="Email" type="email" error={errors.email?.message} {...register("email")} />
        <Select label="Role" error={errors.role?.message} {...register("role")}>
          <option value="ADMIN">Admin</option>
          <option value="MANAGER">Manager</option>
          <option value="EMPLOYEE">Employee</option>
        </Select>
        <div className="mt-2 flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit" isLoading={createUser.isPending}>
            Create user
          </Button>
        </div>
      </form>
    </Modal>
  );
}
