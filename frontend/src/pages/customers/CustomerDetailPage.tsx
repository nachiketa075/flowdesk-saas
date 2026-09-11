import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Receipt } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { PlaceholderPage } from "@/components/ui/PlaceholderPage";
import { Skeleton } from "@/components/ui/Skeleton";
import { useCustomer } from "@/features/customers/hooks";

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-gray-900 dark:text-gray-100">{value || "—"}</dd>
    </div>
  );
}

export function CustomerDetailPage() {
  const { customerId } = useParams<{ customerId: string }>();
  const { data: customer, isLoading } = useCustomer(customerId);

  return (
    <div>
      <Link
        to="/customers"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
      >
        <ArrowLeft className="h-4 w-4" /> Back to customers
      </Link>

      {isLoading ? (
        <div className="mt-4 flex flex-col gap-3">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : customer ? (
        <>
          <div className="mt-3">
            <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{customer.name}</h1>
            {customer.company && (
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{customer.company}</p>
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
                    <Field label="Email" value={customer.email} />
                    <Field label="Phone" value={customer.phone} />
                    <Field label="Address" value={customer.address} />
                    <Field label="City" value={customer.city} />
                    <Field label="State" value={customer.state} />
                    <Field label="Country" value={customer.country} />
                  </dl>
                  {customer.notes && (
                    <div className="mt-4 border-t border-gray-100 pt-4 dark:border-gray-800">
                      <dt className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">
                        Notes
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-300">
                        {customer.notes}
                      </dd>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="flex flex-col gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Total spending</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-semibold text-gray-900 dark:text-gray-100">$0.00</p>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Across 0 orders</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Outstanding balance</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-semibold text-gray-900 dark:text-gray-100">$0.00</p>
                </CardContent>
              </Card>
            </div>
          </div>

          <div className="mt-6">
            <PlaceholderPage
              icon={Receipt}
              title="Purchase history"
              description="Orders placed by this customer will appear here once the order management module is built."
            />
          </div>
        </>
      ) : (
        <p className="mt-6 text-sm text-gray-500 dark:text-gray-400">Customer not found.</p>
      )}
    </div>
  );
}
