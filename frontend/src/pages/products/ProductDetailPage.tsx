import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, History } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton, TableSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useProductTransactions } from "@/features/inventory/hooks";
import { useProduct } from "@/features/products/hooks";
import { formatMoney } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errors";
import type { ProductStatus } from "@/types/product";

const STATUS_VARIANT: Record<ProductStatus, "green" | "gray" | "red"> = {
  ACTIVE: "green",
  INACTIVE: "gray",
  DISCONTINUED: "red",
};

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-gray-900 dark:text-gray-100">{value}</dd>
    </div>
  );
}

export function ProductDetailPage() {
  const { productId } = useParams<{ productId: string }>();
  const { data: product, isLoading, isError, error: productError, refetch } = useProduct(productId);
  const [txPage, setTxPage] = useState(1);
  const { data: transactions, isLoading: isTxLoading } = useProductTransactions(productId, { page: txPage });
  const { user } = useAuth();
  const currency = user?.business_currency ?? "USD";

  return (
    <div>
      <Link
        to="/products"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
      >
        <ArrowLeft className="h-4 w-4" /> Back to products
      </Link>

      {isLoading ? (
        <div className="mt-4 flex flex-col gap-3">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : isError ? (
        <div className="mt-4 flex flex-col items-center gap-3 px-5 py-12 text-center">
          <p className="text-sm text-gray-500 dark:text-gray-400">Could not load product. {getErrorMessage(productError)}</p>
          <Button variant="outline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : product ? (
        <>
          <div className="mt-3 flex items-center gap-3">
            <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{product.name}</h1>
            <Badge variant={STATUS_VARIANT[product.status]}>{product.status}</Badge>
          </div>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">SKU: {product.sku}</p>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle>Details</CardTitle>
                </CardHeader>
                <CardContent>
                  <dl className="grid grid-cols-2 gap-4">
                    <Field label="Category" value={product.category_name || "—"} />
                    <Field label="Supplier" value={product.supplier_name || "—"} />
                    <Field label="Cost price" value={formatMoney(product.cost_price, currency)} />
                    <Field label="Selling price" value={formatMoney(product.selling_price, currency)} />
                    <Field label="Unit" value={product.unit} />
                    <Field label="Minimum stock" value={String(product.minimum_stock)} />
                  </dl>
                  {product.description && (
                    <div className="mt-4 border-t border-gray-100 pt-4 dark:border-gray-800">
                      <dt className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">
                        Description
                      </dt>
                      <dd className="mt-1 text-sm text-gray-700 dark:text-gray-300">{product.description}</dd>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Current stock</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold text-gray-900 dark:text-gray-100">
                  {product.current_stock} <span className="text-sm font-normal text-gray-400">{product.unit}</span>
                </p>
                {product.is_low_stock && (
                  <p className="mt-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                    Below minimum stock ({product.minimum_stock})
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="mt-6 overflow-hidden">
            <CardHeader>
              <CardTitle>Stock history</CardTitle>
            </CardHeader>
            {isTxLoading ? (
              <TableSkeleton rows={4} cols={4} />
            ) : !transactions || transactions.items.length === 0 ? (
              <EmptyState
                icon={History}
                title="No stock movements yet"
                description="Orders and manual adjustments for this product will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                    <tr>
                      <th className="px-5 py-3 font-medium">Type</th>
                      <th className="px-5 py-3 font-medium">Change</th>
                      <th className="px-5 py-3 font-medium">Resulting stock</th>
                      <th className="px-5 py-3 font-medium">Note</th>
                      <th className="px-5 py-3 font-medium">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {transactions.items.map((t) => (
                      <tr key={t.id}>
                        <td className="px-5 py-3">
                          <Badge variant="gray">{t.type}</Badge>
                        </td>
                        <td
                          className={`px-5 py-3 font-medium ${
                            t.quantity >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-red-600 dark:text-red-400"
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
            {transactions && <Pagination meta={transactions.meta} onPageChange={setTxPage} itemLabel="transactions" />}
          </Card>
        </>
      ) : (
        <p className="mt-6 text-sm text-gray-500 dark:text-gray-400">Product not found.</p>
      )}
    </div>
  );
}
