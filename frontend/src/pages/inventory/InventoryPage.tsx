import { useState } from "react";
import { ClipboardList, Plus } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { InventoryAdjustmentModal } from "@/features/inventory/InventoryAdjustmentModal";
import { useInventoryTransactions } from "@/features/inventory/hooks";
import { useProducts } from "@/features/products/hooks";
import { getErrorMessage } from "@/utils/errors";
import type { InventoryTransactionType } from "@/types/inventory";

const TYPE_VARIANT: Record<InventoryTransactionType, "gray" | "brand" | "green" | "red" | "amber"> = {
  RECEIVED: "green",
  SOLD: "brand",
  ADJUSTED: "amber",
  RETURNED: "gray",
};

export function InventoryPage() {
  const { hasPermission } = useAuth();
  const [page, setPage] = useState(1);
  const [productId, setProductId] = useState("");
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);

  const { data: products } = useProducts({ page: 1, pageSize: 100 });
  const { data, isLoading, isError, error, refetch } = useInventoryTransactions({ page, productId: productId || undefined });
  const canCreate = hasPermission("inventory:create");

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Inventory</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Stock movements across your catalog.</p>
        </div>
        {canCreate && (
          <Button onClick={() => setIsAdjustOpen(true)}>
            <Plus className="h-4 w-4" /> Adjust stock
          </Button>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Select
          className="h-10 w-56"
          value={productId}
          onChange={(e) => {
            setProductId(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All products</option>
          {products?.items.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </div>

      <Card className="mt-4 overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
            <p className="text-sm text-gray-500 dark:text-gray-400">Could not load inventory transactions. {getErrorMessage(error)}</p>
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title={productId ? "No transactions for this product" : "No inventory movements yet"}
            description="Stock changes from orders and manual adjustments will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Product</th>
                  <th className="px-5 py-3 font-medium">Type</th>
                  <th className="px-5 py-3 font-medium">Change</th>
                  <th className="px-5 py-3 font-medium">Resulting stock</th>
                  <th className="px-5 py-3 font-medium">Note</th>
                  <th className="px-5 py-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.items.map((t) => (
                  <tr key={t.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="px-5 py-3">
                      <p className="font-medium text-gray-900 dark:text-gray-100">{t.product_name}</p>
                      <p className="text-xs text-gray-400">{t.product_sku}</p>
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={TYPE_VARIANT[t.type]}>{t.type}</Badge>
                    </td>
                    <td
                      className={`px-5 py-3 font-medium ${
                        t.quantity >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      {t.quantity >= 0 ? `+${t.quantity}` : t.quantity}
                    </td>
                    <td className="px-5 py-3 text-gray-700 dark:text-gray-300">{t.resulting_stock}</td>
                    <td className="px-5 py-3 text-gray-500 dark:text-gray-400">{t.note || "—"}</td>
                    <td className="px-5 py-3 text-gray-500 dark:text-gray-400">
                      {new Date(t.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && <Pagination meta={data.meta} onPageChange={setPage} itemLabel="transactions" />}
      </Card>

      <InventoryAdjustmentModal isOpen={isAdjustOpen} onClose={() => setIsAdjustOpen(false)} />
    </div>
  );
}
