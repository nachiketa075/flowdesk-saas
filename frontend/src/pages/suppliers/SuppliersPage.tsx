import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Truck } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { SupplierFormModal } from "@/features/suppliers/SupplierFormModal";
import { useDeleteSupplier, useSuppliers } from "@/features/suppliers/hooks";
import { getErrorMessage } from "@/utils/errors";
import type { Supplier } from "@/types/supplier";

export function SuppliersPage() {
  const { hasPermission } = useAuth();
  const { success, error: toastError } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [formState, setFormState] = useState<{ open: boolean; supplier: Supplier | null }>({
    open: false,
    supplier: null,
  });
  const [pendingDelete, setPendingDelete] = useState<Supplier | null>(null);

  const { data, isLoading, isError, error, refetch } = useSuppliers({ page, search });
  const deleteSupplier = useDeleteSupplier();

  const canCreate = hasPermission("suppliers:create");
  const canUpdate = hasPermission("suppliers:update");
  const canDelete = hasPermission("suppliers:delete");

  const handleDelete = async () => {
    if (!pendingDelete) return;
    try {
      await deleteSupplier.mutateAsync(pendingDelete.id);
      success("Supplier deleted");
    } catch (error) {
      toastError("Could not delete supplier", getErrorMessage(error));
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Suppliers</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Manage the vendors you purchase inventory from.
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setFormState({ open: true, supplier: null })}>
            <Plus className="h-4 w-4" /> Add supplier
          </Button>
        )}
      </div>

      <div className="mt-6">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search by name, company, email..."
        />
      </div>

      <Card className="mt-4 overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
            <p className="text-sm text-gray-500 dark:text-gray-400">Could not load suppliers. {getErrorMessage(error)}</p>
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={Truck}
            title={search ? "No matching suppliers" : "No suppliers yet"}
            description={search ? "Try a different search term." : "Add your first supplier to get started."}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Company</th>
                  <th className="px-5 py-3 font-medium">Email</th>
                  <th className="px-5 py-3 font-medium">Phone</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.items.map((s) => (
                  <tr key={s.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="px-5 py-3 font-medium text-gray-900 dark:text-gray-100">
                      <Link to={`/suppliers/${s.id}`} className="hover:text-brand-600 dark:hover:text-brand-400">
                        {s.name}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{s.company || "—"}</td>
                    <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{s.email || "—"}</td>
                    <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{s.phone || "—"}</td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex justify-end gap-3 text-xs font-medium">
                        {canUpdate && (
                          <button
                            onClick={() => setFormState({ open: true, supplier: s })}
                            className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                          >
                            Edit
                          </button>
                        )}
                        {canDelete && (
                          <button
                            onClick={() => setPendingDelete(s)}
                            className="text-red-600 hover:text-red-700 dark:text-red-400"
                          >
                            Delete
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

        {data && <Pagination meta={data.meta} onPageChange={setPage} itemLabel="suppliers" />}
      </Card>

      <SupplierFormModal
        isOpen={formState.open}
        onClose={() => setFormState({ open: false, supplier: null })}
        supplier={formState.supplier}
      />

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        onConfirm={handleDelete}
        title="Delete supplier"
        description={`${pendingDelete?.name} will be permanently removed.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
