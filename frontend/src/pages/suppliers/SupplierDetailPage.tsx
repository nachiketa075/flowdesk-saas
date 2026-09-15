import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Package, PackagePlus } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useProducts } from "@/features/products/hooks";
import { usePurchaseOrders } from "@/features/purchaseOrders/hooks";
import { useSupplier } from "@/features/suppliers/hooks";
import { formatMoney } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errors";
import type { PurchaseOrderStatus } from "@/types/purchaseOrder";

const PO_STATUS_VARIANT: Record<PurchaseOrderStatus, "gray" | "brand" | "green" | "red" | "amber"> = {
  DRAFT: "gray",
  ORDERED: "brand",
  PARTIALLY_RECEIVED: "amber",
  RECEIVED: "green",
  CANCELLED: "red",
};

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-gray-900 dark:text-gray-100">{value || "—"}</dd>
    </div>
  );
}

export function SupplierDetailPage() {
  const { supplierId } = useParams<{ supplierId: string }>();
  const { hasPermission } = useAuth();
  const [productPage, setProductPage] = useState(1);
  const { data: supplier, isLoading, isError, error: supplierError, refetch } = useSupplier(supplierId);
  const products = useProducts({ page: productPage, pageSize: 10, supplierId, sortBy: "name", sortDir: "asc" });
  const canReadPurchaseOrders = hasPermission("purchase_orders:read");
  const purchaseOrders = usePurchaseOrders({ page: 1, pageSize: 5, supplierId }, canReadPurchaseOrders && Boolean(supplierId));

  return (
    <div>
      <Link
        to="/suppliers"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
      >
        <ArrowLeft className="h-4 w-4" /> Back to suppliers
      </Link>

      {isLoading ? (
        <div className="mt-4 flex flex-col gap-3">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : isError ? (
        <div className="mt-4 flex flex-col items-center gap-3 px-5 py-12 text-center">
          <p className="text-sm text-gray-500 dark:text-gray-400">Could not load supplier. {getErrorMessage(supplierError)}</p>
          <Button variant="outline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : supplier ? (
        <>
          <div className="mt-3">
            <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{supplier.name}</h1>
            {supplier.company && (
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{supplier.company}</p>
            )}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle>Contact information</CardTitle>
                </CardHeader>
                <CardContent>
                  <dl className="grid grid-cols-2 gap-4">
                    <Field label="Email" value={supplier.email} />
                    <Field label="Phone" value={supplier.phone} />
                    <Field label="Address" value={supplier.address} />
                    <Field label="City" value={supplier.city} />
                    <Field label="State" value={supplier.state} />
                    <Field label="Country" value={supplier.country} />
                    <Field label="Tax ID" value={supplier.tax_id} />
                  </dl>
                  {supplier.notes && (
                    <div className="mt-4 border-t border-gray-100 pt-4 dark:border-gray-800">
                      <dt className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">
                        Notes
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-300">
                        {supplier.notes}
                      </dd>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Products supplied</CardTitle>
              </CardHeader>
              <CardContent>
                {products.isLoading ? <Skeleton className="h-9 w-20" /> : products.isError ? <span className="text-sm text-red-600">Unavailable</span> : <><p className="text-2xl font-semibold text-gray-900 dark:text-gray-100">{products.data?.meta.total ?? 0}</p><p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Linked products</p></>}
              </CardContent>
            </Card>
          </div>

          <div className="mt-6">
            <Card>
              <CardHeader>
                <CardTitle>Products supplied</CardTitle>
              </CardHeader>
              {products.isLoading ? <div className="p-5"><Skeleton className="h-32" /></div> : products.isError ? <EmptyState icon={Package} title="Could not load products" description="Try loading this supplier's products again." action={<Button variant="outline" onClick={() => products.refetch()}>Retry</Button>} /> : products.data && products.data.items.length > 0 ? (
                <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                      <tr>
                        <th className="px-5 py-2.5 font-medium">Product</th>
                        <th className="px-5 py-2.5 font-medium">SKU</th>
                        <th className="px-5 py-2.5 font-medium">Stock</th>
                        <th className="px-5 py-2.5 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {products.data.items.map((p) => (
                        <tr key={p.id}>
                          <td className="px-5 py-2.5">
                            <Link to={`/products/${p.id}`} className="font-medium text-gray-900 hover:text-brand-600 dark:text-gray-100 dark:hover:text-brand-400">
                              {p.name}
                            </Link>
                          </td>
                          <td className="px-5 py-2.5 text-gray-500 dark:text-gray-400">{p.sku}</td>
                          <td className="px-5 py-2.5 text-gray-600 dark:text-gray-300">
                            {p.current_stock} {p.unit}
                          </td>
                          <td className="px-5 py-2.5 text-gray-600 dark:text-gray-300">
                            <Badge variant={p.status === "ACTIVE" ? "green" : "gray"}>{p.status}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination meta={products.data.meta} onPageChange={setProductPage} itemLabel="products" />
                </>
              ) : (
                <EmptyState icon={Package} title="No products yet" description="Products from this supplier will appear here." />
              )}
            </Card>
          </div>

          {canReadPurchaseOrders && (
            <div className="mt-6">
              <Card>
                <CardHeader>
                  <CardTitle>Recent purchase orders</CardTitle>
                </CardHeader>
                {purchaseOrders.isLoading ? (
                  <div className="p-5">
                    <Skeleton className="h-32" />
                  </div>
                ) : purchaseOrders.isError ? (
                  <EmptyState
                    icon={PackagePlus}
                    title="Could not load purchase orders"
                    description="Try loading this supplier's purchase orders again."
                    action={
                      <Button variant="outline" onClick={() => purchaseOrders.refetch()}>
                        Retry
                      </Button>
                    }
                  />
                ) : purchaseOrders.data && purchaseOrders.data.items.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                        <tr>
                          <th className="px-5 py-2.5 font-medium">PO number</th>
                          <th className="px-5 py-2.5 font-medium">Date</th>
                          <th className="px-5 py-2.5 font-medium">Status</th>
                          <th className="px-5 py-2.5 font-medium">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                        {purchaseOrders.data.items.map((po) => (
                          <tr key={po.id}>
                            <td className="px-5 py-2.5">
                              <Link
                                to={`/purchase-orders/${po.id}`}
                                className="font-medium text-gray-900 hover:text-brand-600 dark:text-gray-100 dark:hover:text-brand-400"
                              >
                                {po.purchase_order_number}
                              </Link>
                            </td>
                            <td className="px-5 py-2.5 text-gray-500 dark:text-gray-400">
                              {new Date(po.order_date).toLocaleDateString()}
                            </td>
                            <td className="px-5 py-2.5">
                              <Badge variant={PO_STATUS_VARIANT[po.status]}>{po.status.replace("_", " ")}</Badge>
                            </td>
                            <td className="px-5 py-2.5 text-gray-600 dark:text-gray-300">
                              {formatMoney(po.total, po.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState
                    icon={PackagePlus}
                    title="No purchase orders yet"
                    description="Purchase orders placed with this supplier will appear here."
                  />
                )}
              </Card>
            </div>
          )}
        </>
      ) : (
        <p className="mt-6 text-sm text-gray-500 dark:text-gray-400">Supplier not found.</p>
      )}
    </div>
  );
}
