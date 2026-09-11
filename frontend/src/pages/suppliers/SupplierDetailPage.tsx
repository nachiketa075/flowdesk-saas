import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Package, Receipt } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PlaceholderPage } from "@/components/ui/PlaceholderPage";
import { Skeleton } from "@/components/ui/Skeleton";
import { useProducts } from "@/features/products/hooks";
import { useSupplier } from "@/features/suppliers/hooks";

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
  const { data: supplier, isLoading } = useSupplier(supplierId);
  const { data: products } = useProducts({ page: 1, pageSize: 50, supplierId });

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
                <CardTitle>Outstanding payments</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold text-gray-900 dark:text-gray-100">$0.00</p>
              </CardContent>
            </Card>
          </div>

          <div className="mt-6">
            <Card>
              <CardHeader>
                <CardTitle>Products supplied</CardTitle>
              </CardHeader>
              {products && products.items.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                      <tr>
                        <th className="px-5 py-2.5 font-medium">Product</th>
                        <th className="px-5 py-2.5 font-medium">SKU</th>
                        <th className="px-5 py-2.5 font-medium">Stock</th>
                        <th className="px-5 py-2.5 font-medium">Price</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {products.items.map((p) => (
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
                            ${Number(p.selling_price).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState icon={Package} title="No products yet" description="Products from this supplier will appear here." />
              )}
            </Card>
          </div>

          <div className="mt-6">
            <PlaceholderPage
              icon={Receipt}
              title="Purchase history"
              description="Purchase orders and payments to this supplier will appear here once the inventory and payments modules are built."
            />
          </div>
        </>
      ) : (
        <p className="mt-6 text-sm text-gray-500 dark:text-gray-400">Supplier not found.</p>
      )}
    </div>
  );
}
