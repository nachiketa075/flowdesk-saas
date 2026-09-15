import { useState } from "react";
import { Pencil, Plus, UserCog, UserX } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { CreateUserModal } from "@/features/users/CreateUserModal";
import { EditUserModal } from "@/features/users/EditUserModal";
import { useDeleteUser, useUsers } from "@/features/users/hooks";
import { getErrorMessage } from "@/utils/errors";
import type { BusinessUser } from "@/types/user";

const ROLE_BADGE: Record<string, "brand" | "amber" | "gray"> = {
  OWNER: "brand",
  ADMIN: "amber",
  MANAGER: "gray",
  EMPLOYEE: "gray",
};

export function UsersPage() {
  const { user: currentUser, hasPermission } = useAuth();
  const { error: toastError, success } = useToast();
  const [page, setPage] = useState(1);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<BusinessUser | null>(null);
  const [editingUser, setEditingUser] = useState<BusinessUser | null>(null);

  const { data, isLoading, isError, error, refetch } = useUsers(page);
  const deleteUser = useDeleteUser();

  const canCreate = hasPermission("users:create");
  const canDelete = hasPermission("users:delete");
  const canUpdate = hasPermission("users:update");

  const handleDeactivate = async () => {
    if (!pendingDelete) return;
    try {
      await deleteUser.mutateAsync(pendingDelete.id);
      success("User deactivated", `${pendingDelete.full_name} no longer has access.`);
    } catch (error) {
      toastError("Could not deactivate user", getErrorMessage(error));
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Users & Roles</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Manage who has access to your business and what they can do.
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setIsCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Add user
          </Button>
        )}
      </div>

      <Card className="mt-6 overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
            <p className="text-sm text-gray-500 dark:text-gray-400">Could not load users. {getErrorMessage(error)}</p>
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <EmptyState icon={UserCog} title="No users yet" description="Add your first team member to get started." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Email</th>
                  <th className="px-5 py-3 font-medium">Role</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Last login</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.items.map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-3 font-medium text-gray-900 dark:text-gray-100">
                      {u.full_name}
                      {u.id === currentUser?.id && (
                        <span className="ml-2 text-xs font-normal text-gray-400">(you)</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{u.email}</td>
                    <td className="px-5 py-3">
                      <Badge variant={ROLE_BADGE[u.role]}>{u.role}</Badge>
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={u.is_active ? "green" : "gray"}>
                        {u.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-gray-500 dark:text-gray-400">
                      {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : "Never"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex items-center justify-end gap-3">
                      {canUpdate && <button onClick={() => setEditingUser(u)} aria-label={`Edit ${u.full_name}`} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"><Pencil className="h-3.5 w-3.5" /> Edit</button>}
                      {canDelete && u.id !== currentUser?.id && u.is_active && (
                        <button
                          onClick={() => setPendingDelete(u)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400"
                        >
                          <UserX className="h-3.5 w-3.5" /> Deactivate
                        </button>
                      )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.meta.total_pages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-100 px-5 py-3 text-sm dark:border-gray-800">
            <span className="text-gray-500 dark:text-gray-400">
              Page {data.meta.page} of {data.meta.total_pages} &middot; {data.meta.total} users
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.meta.total_pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      <CreateUserModal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} />
      <EditUserModal user={editingUser} isOpen={editingUser !== null} onClose={() => setEditingUser(null)} />

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        onConfirm={handleDeactivate}
        title="Deactivate user"
        description={`${pendingDelete?.full_name} will lose access to this business immediately. This can be reversed later.`}
        confirmLabel="Deactivate"
      />
    </div>
  );
}
