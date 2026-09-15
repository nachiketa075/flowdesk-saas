import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownAZ, ArrowUpAZ, Plus, Users } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { CustomerFormModal } from "@/features/customers/CustomerFormModal";
import { useCustomers, useDeleteCustomer } from "@/features/customers/hooks";
import { getErrorMessage } from "@/utils/errors";
import type { Customer } from "@/types/customer";

export function CustomersPage() {
  const { hasPermission } = useAuth();
  const { success, error: toastError } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [formState, setFormState] = useState<{ open: boolean; customer: Customer | null }>({
    open: false,
    customer: null,
  });
  const [pendingDelete, setPendingDelete] = useState<Customer | null>(null);

  const { data, isLoading, isError, error, refetch } = useCustomers({ page, search, sortBy: "name", sortDir });
  const deleteCustomer = useDeleteCustomer();

  const canCreate = hasPermission("customers:create");
  const canUpdate = hasPermission("customers:update");
  const canDelete = hasPermission("customers:delete");

  const handleDelete = async () => {
    if (!pendingDelete) return;
    try {
      await deleteCustomer.mutateAsync(pendingDelete.id);
      success("Customer deleted");
    } catch (error) {
      toastError("Could not delete customer", getErrorMessage(error));
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Customers</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Manage your customer relationships and contact details.
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setFormState({ open: true, customer: null })}>
            <Plus className="h-4 w-4" /> Add customer
          </Button>
        )}
      </div>

      <div className="mt-6 flex items-center justify-between gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search by name, email, phone, company..."
        />
        <button
          onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
          className="flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          {sortDir === "asc" ? <ArrowDownAZ className="h-4 w-4" /> : <ArrowUpAZ className="h-4 w-4" />}
          Name
        </button>
      </div>

      <Card className="mt-4 overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
            <p className="text-sm text-gray-500 dark:text-gray-400">Could not load customers. {getErrorMessage(error)}</p>
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={Users}
            title={search ? "No matching customers" : "No customers yet"}
            description={search ? "Try a different search term." : "Add your first customer to get started."}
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
                {data.items.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="px-5 py-3 font-medium text-gray-900 dark:text-gray-100">
                      <Link to={`/customers/${c.id}`} className="hover:text-brand-600 dark:hover:text-brand-400">
                        {c.name}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{c.company || "—"}</td>
                    <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{c.email || "—"}</td>
                    <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{c.phone || "—"}</td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex justify-end gap-3 text-xs font-medium">
                        {canUpdate && (
                          <button
                            onClick={() => setFormState({ open: true, customer: c })}
                            className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                          >
                            Edit
                          </button>
                        )}
                        {canDelete && (
                          <button
                            onClick={() => setPendingDelete(c)}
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

        {data && <Pagination meta={data.meta} onPageChange={setPage} itemLabel="customers" />}
      </Card>

      <CustomerFormModal
        isOpen={formState.open}
        onClose={() => setFormState({ open: false, customer: null })}
        customer={formState.customer}
      />

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        onConfirm={handleDelete}
        title="Delete customer"
        description={`${pendingDelete?.name} will be permanently removed.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
