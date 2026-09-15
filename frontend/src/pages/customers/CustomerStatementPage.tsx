import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, FileText } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton, TableSkeleton } from "@/components/ui/Skeleton";
import { cardEnter, cardHover, fadeUp, staggerContainer } from "@/components/motion/variants";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { downloadCustomerStatementPdf } from "@/api/customers";
import { useCustomerStatement } from "@/features/customers/hooks";
import { formatMoney } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errors";
import type { CustomerStatementRow, CustomerStatementRowType } from "@/types/customer";

const ROW_LABEL: Record<CustomerStatementRowType, string> = {
  INVOICE_ISSUED: "Invoice issued",
  PAYMENT_RECEIVED: "Payment received",
  PAYMENT_REFUNDED: "Payment refunded",
};

const ROW_BADGE: Record<CustomerStatementRowType, "gray" | "brand" | "green" | "red" | "amber"> = {
  INVOICE_ISSUED: "brand",
  PAYMENT_RECEIVED: "green",
  PAYMENT_REFUNDED: "red",
};

function ReferenceLink({ row, canReadInvoices, canReadOrders }: { row: CustomerStatementRow; canReadInvoices: boolean; canReadOrders: boolean }) {
  if (row.invoice_id && canReadInvoices) {
    return <Link to={`/invoices/${row.invoice_id}`} className="font-medium text-brand-600 hover:underline dark:text-brand-400">{row.reference}</Link>;
  }
  if (row.order_id && canReadOrders) {
    return <Link to={`/orders/${row.order_id}`} className="font-medium text-brand-600 hover:underline dark:text-brand-400">{row.reference}</Link>;
  }
  return <span className="text-gray-700 dark:text-gray-300">{row.reference}</span>;
}

export function CustomerStatementPage() {
  const { customerId } = useParams<{ customerId: string }>();
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch } = useCustomerStatement(customerId, page);
  const { hasPermission } = useAuth();
  const toast = useToast();
  const reduceMotion = useReducedMotion();
  const [isDownloading, setIsDownloading] = useState(false);

  const canReadInvoices = hasPermission("invoices:read");
  const canReadOrders = hasPermission("orders:read");

  const handleDownload = async () => {
    if (!customerId || !data) return;
    setIsDownloading(true);
    try {
      await downloadCustomerStatementPdf(customerId, data.statement.customer.name);
    } catch (error) {
      toast.error("Could not download statement", getErrorMessage(error));
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div>
      <Link
        to={`/customers/${customerId}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
      >
        <ArrowLeft className="h-4 w-4" /> Back to customer
      </Link>

      {isLoading ? (
        <div className="mt-4 flex flex-col gap-3">
          <Skeleton className="h-8 w-64" />
          <div className="grid gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-24" />)}
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      ) : isError || !data ? (
        <Card className="mt-4">
          <EmptyState
            icon={FileText}
            title="Could not load this statement"
            description="Check your connection and try again."
            action={<Button variant="outline" onClick={() => refetch()}>Retry</Button>}
          />
        </Card>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
              Statement &middot; {data.statement.customer.name}
            </h1>
            <Button variant="outline" onClick={handleDownload} isLoading={isDownloading}>
              <Download className="h-4 w-4" /> Download PDF
            </Button>
          </div>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Generated {new Date(data.statement.generated_at).toLocaleString()} &middot; {data.statement.business.name}
          </p>

          <motion.div
            className="mt-6 grid gap-3 sm:grid-cols-3"
            initial={reduceMotion ? false : "hidden"}
            animate="visible"
            variants={reduceMotion ? undefined : staggerContainer}
          >
            {[
              { label: "Total invoiced", value: data.statement.summary.total_invoiced },
              { label: "Total paid", value: data.statement.summary.total_paid },
              { label: "Outstanding balance", value: data.statement.summary.outstanding_balance },
            ].map((item) => (
              <motion.div key={item.label} variants={reduceMotion ? undefined : cardEnter} whileHover={reduceMotion ? undefined : cardHover}>
                <Card>
                  <CardContent>
                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{item.label}</p>
                    <p className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-100">
                      {formatMoney(item.value, data.statement.summary.currency)}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </motion.div>

          <motion.div
            className="mt-6"
            initial={reduceMotion ? false : "hidden"}
            animate="visible"
            variants={reduceMotion ? undefined : fadeUp}
          >
            <Card>
              <CardHeader><CardTitle>Transaction history</CardTitle></CardHeader>
              {isLoading ? (
                <TableSkeleton rows={6} cols={7} />
              ) : data.statement.rows.length === 0 ? (
                <EmptyState icon={FileText} title="No statement activity yet" description="Invoices and payments for this customer will appear here." />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                        <tr>
                          {["Date", "Type", "Reference", "Description", "Debit", "Credit", "Balance"].map((heading) => (
                            <th key={heading} scope="col" className="whitespace-nowrap px-5 py-3 font-medium last:text-right">{heading}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                        {data.statement.rows.map((row, index) => (
                          <tr key={`${row.type}-${row.reference}-${index}`} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                            <td className="whitespace-nowrap px-5 py-3 text-gray-500 dark:text-gray-400">{new Date(row.date).toLocaleDateString()}</td>
                            <td className="whitespace-nowrap px-5 py-3"><Badge variant={ROW_BADGE[row.type]}>{ROW_LABEL[row.type]}</Badge></td>
                            <td className="whitespace-nowrap px-5 py-3">
                              <ReferenceLink row={row} canReadInvoices={canReadInvoices} canReadOrders={canReadOrders} />
                            </td>
                            <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{row.description}</td>
                            <td className="whitespace-nowrap px-5 py-3 text-gray-900 dark:text-gray-100">
                              {row.debit !== "0.00" ? formatMoney(row.debit, data.statement.summary.currency) : "—"}
                            </td>
                            <td className="whitespace-nowrap px-5 py-3 text-gray-900 dark:text-gray-100">
                              {row.credit !== "0.00" ? formatMoney(row.credit, data.statement.summary.currency) : "—"}
                            </td>
                            <td className="whitespace-nowrap px-5 py-3 text-right font-medium text-gray-900 dark:text-gray-100">
                              {formatMoney(row.balance, data.statement.summary.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination meta={data.meta} onPageChange={setPage} itemLabel="transactions" />
                </>
              )}
            </Card>
          </motion.div>
        </>
      )}
    </div>
  );
}
