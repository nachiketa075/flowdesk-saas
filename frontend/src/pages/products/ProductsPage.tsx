import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Boxes, FolderCog, Plus } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { Select } from "@/components/ui/Select";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useCategories } from "@/features/categories/hooks";
import { ManageCategoriesModal } from "@/features/categories/ManageCategoriesModal";
import { ProductFormModal } from "@/features/products/ProductFormModal";
import { useDeleteProduct, useProducts } from "@/features/products/hooks";
import { formatMoney } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errors";
import type { Product, ProductStatus } from "@/types/product";

const STATUS_VARIANT: Record<ProductStatus, "green" | "gray" | "red"> = {
  ACTIVE: "green",
  INACTIVE: "gray",
  DISCONTINUED: "red",
};

export function ProductsPage() {
  const { hasPermission, user } = useAuth();
  const { success, error: toastError } = useToast();
  const currency = user?.business_currency ?? "USD";
  const { data: categories } = useCategories();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState<ProductStatus | "">("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [formState, setFormState] = useState<{ open: boolean; product: Product | null }>({
    open: false,
    product: null,
  });
  const [isManageCategoriesOpen, setIsManageCategoriesOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Product | null>(null);

  const { data, isLoading, isError, error, refetch } = useProducts({
    page,
    search,
    categoryId: categoryId || undefined,
    status: status || undefined,
    lowStockOnly,
  });
  const deleteProduct = useDeleteProduct();

  const canCreate = hasPermission("products:create");
  const canUpdate = hasPermission("products:update");
  const canDelete = hasPermission("products:delete");

  const handleDelete = async () => {
    if (!pendingDelete) return;
    try {
      await deleteProduct.mutateAsync(pendingDelete.id);
      success("Product deleted");
    } catch (error) {
      toastError("Could not delete product", getErrorMessage(error));
    }
  };

  const resetToFirstPage = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Products</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Manage your product catalog and pricing.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setIsManageCategoriesOpen(true)}>
            <FolderCog className="h-4 w-4" /> Categories
          </Button>
          {canCreate && (
            <Button onClick={() => setFormState({ open: true, product: null })}>
              <Plus className="h-4 w-4" /> Add product
            </Button>
          )}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={resetToFirstPage(setSearch)}
          placeholder="Search by name or SKU..."
        />
        <Select
          className="h-10 w-44"
          value={categoryId}
          onChange={(e) => resetToFirstPage(setCategoryId)(e.target.value)}
        >
          <option value="">All categories</option>
          {categories?.items.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select
          className="h-10 w-40"
          value={status}
          onChange={(e) => resetToFirstPage(setStatus)(e.target.value as ProductStatus | "")}
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
          <option value="DISCONTINUED">Discontinued</option>
        </Select>
        <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => resetToFirstPage(setLowStockOnly)(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
          />
          Low stock only
        </label>
      </div>

      <Card className="mt-4 overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
            <p className="text-sm text-gray-500 dark:text-gray-400">Could not load products. {getErrorMessage(error)}</p>
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title={search || categoryId || status || lowStockOnly ? "No matching products" : "No products yet"}
            description={
              search || categoryId || status || lowStockOnly
                ? "Try adjusting your filters."
                : "Add your first product to get started."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Product</th>
                  <th className="px-5 py-3 font-medium">Category</th>
                  <th className="px-5 py-3 font-medium">Stock</th>
                  <th className="px-5 py-3 font-medium">Price</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.items.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="px-5 py-3">
                      <Link
                        to={`/products/${p.id}`}
                        className="font-medium text-gray-900 hover:text-brand-600 dark:text-gray-100 dark:hover:text-brand-400"
                      >
                        {p.name}
                      </Link>
                      <p className="text-xs text-gray-400">{p.sku}</p>
                    </td>
                    <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{p.category_name || "—"}</td>
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-1.5 text-gray-700 dark:text-gray-300">
                        {p.current_stock} {p.unit}
                        {p.is_low_stock && <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-gray-700 dark:text-gray-300">
                      {formatMoney(p.selling_price, currency)}
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={STATUS_VARIANT[p.status]}>{p.status}</Badge>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex justify-end gap-3 text-xs font-medium">
                        {canUpdate && (
                          <button
                            onClick={() => setFormState({ open: true, product: p })}
                            className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                          >
                            Edit
                          </button>
                        )}
                        {canDelete && (
                          <button
                            onClick={() => setPendingDelete(p)}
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

        {data && <Pagination meta={data.meta} onPageChange={setPage} itemLabel="products" />}
      </Card>

      <ProductFormModal
        isOpen={formState.open}
        onClose={() => setFormState({ open: false, product: null })}
        product={formState.product}
      />
      <ManageCategoriesModal isOpen={isManageCategoriesOpen} onClose={() => setIsManageCategoriesOpen(false)} />

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        onConfirm={handleDelete}
        title="Delete product"
        description={`${pendingDelete?.name} will be permanently removed.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
