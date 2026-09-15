import { AlertTriangle, BarChart3, PackageSearch, ShieldAlert, ShoppingCart } from "lucide-react";
import { isAxiosError } from "axios";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton, TableSkeleton } from "@/components/ui/Skeleton";
import { cardEnter, cardHover, fadeUp, staggerContainer } from "@/components/motion/variants";
import { useAuth } from "@/context/AuthContext";
import { useDashboardSummary } from "@/features/dashboard/hooks";
import { ReportChart } from "@/features/reports/ReportChart";
import { formatMoney } from "@/utils/currency";
import type { DashboardRecentOrder } from "@/types/dashboard";
import type { OrderStatus } from "@/types/order";

const ORDER_STATUS_VARIANT: Record<OrderStatus, "gray" | "brand" | "green" | "red" | "amber"> = {
  PENDING: "gray",
  CONFIRMED: "brand",
  PROCESSING: "amber",
  SHIPPED: "brand",
  DELIVERED: "green",
  CANCELLED: "red",
  REFUNDED: "red",
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString();
}

function KpiGrid({ items }: { items: { label: string; value: string }[] }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
      variants={reduceMotion ? undefined : staggerContainer}
    >
      {items.map((item) => (
        <motion.div key={item.label} variants={reduceMotion ? undefined : cardEnter} whileHover={reduceMotion ? undefined : cardHover}>
          <Card>
            <CardContent>
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{item.label}</p>
              <p className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-100">{item.value}</p>
            </CardContent>
          </Card>
        </motion.div>
      ))}
    </motion.div>
  );
}

function RecentOrdersCard({ orders, canReadOrders }: { orders: DashboardRecentOrder[]; canReadOrders: boolean }) {
  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <CardTitle>Recent orders</CardTitle>
        {canReadOrders && (
          <Link to="/orders" className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400">View all orders</Link>
        )}
      </CardHeader>
      {!canReadOrders ? (
        <CardContent><p className="text-sm text-gray-500 dark:text-gray-400">You don&apos;t have permission to view orders.</p></CardContent>
      ) : orders.length === 0 ? (
        <EmptyState icon={ShoppingCart} title="No orders yet" description="New orders will show up here." />
      ) : (
        <div className="divide-y divide-gray-100 dark:divide-gray-800">
          {orders.map((order) => (
            <Link
              key={order.id}
              to={`/orders/${order.id}`}
              className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-gray-50 dark:hover:bg-gray-800/50"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-gray-900 dark:text-gray-100">{order.order_number}</p>
                <p className="truncate text-xs text-gray-500 dark:text-gray-400">{order.customer_name} · {formatDate(order.created_at)}</p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="font-medium text-gray-900 dark:text-gray-100">{formatMoney(order.total, order.currency)}</span>
                <Badge variant={ORDER_STATUS_VARIANT[order.status]}>{order.status}</Badge>
              </div>
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
}

function InventoryAlertsCard({
  alerts, canReadInventory,
}: {
  alerts: { id: string; product_name: string; sku: string; current_stock: number; minimum_stock: number; stock_state: "OUT_OF_STOCK" | "LOW_STOCK" }[];
  canReadInventory: boolean;
}) {
  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <CardTitle>Inventory alerts</CardTitle>
        {canReadInventory && (
          <Link to="/inventory" className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400">View inventory</Link>
        )}
      </CardHeader>
      {!canReadInventory ? (
        <CardContent><p className="text-sm text-gray-500 dark:text-gray-400">You don&apos;t have permission to view inventory.</p></CardContent>
      ) : alerts.length === 0 ? (
        <EmptyState icon={PackageSearch} title="No low-stock items" description="Every product is above its minimum stock level." />
      ) : (
        <div className="divide-y divide-gray-100 dark:divide-gray-800">
          {alerts.map((alert) => (
            <div key={alert.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium text-gray-900 dark:text-gray-100">{alert.product_name}</p>
                <p className="truncate text-xs text-gray-500 dark:text-gray-400">{alert.sku} · {alert.current_stock} / {alert.minimum_stock} min</p>
              </div>
              <Badge variant={alert.stock_state === "OUT_OF_STOCK" ? "red" : "amber"}>
                {alert.stock_state === "OUT_OF_STOCK" ? "Out of stock" : "Low stock"}
              </Badge>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function DashboardPage() {
  const { user, hasPermission } = useAuth();
  const { data, isLoading, isError, error, refetch } = useDashboardSummary();
  const canReadOrders = hasPermission("orders:read");
  const canReadInventory = hasPermission("inventory:read") || hasPermission("products:read");
  const isForbidden = isAxiosError(error) && error.response?.status === 403;
  const reduceMotion = useReducedMotion();

  return (
    <div>
      <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
        Welcome back, {user?.full_name.split(" ")[0]}
      </h1>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        Here&apos;s what&apos;s happening at {user?.business_name} · Last 30 days
        {data && ` (${formatDate(data.period.start_date)} – ${formatDate(data.period.end_date)})`}
      </p>

      {isLoading ? (
        <div className="mt-6 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-24" />)}
          </div>
          <Card><TableSkeleton rows={5} cols={4} /></Card>
        </div>
      ) : isForbidden ? (
        <Card className="mt-6">
          <EmptyState
            icon={ShieldAlert}
            title="You don't have access to the dashboard"
            description="Ask a business owner or admin to grant you the dashboard permission."
          />
        </Card>
      ) : isError || !data ? (
        <Card className="mt-6">
          <EmptyState
            icon={BarChart3}
            title="Could not load your dashboard"
            description="Check your connection and try again."
            action={<Button variant="outline" onClick={() => refetch()}>Try again</Button>}
          />
        </Card>
      ) : (
        <div className="mt-6 space-y-4">
          <KpiGrid
            items={[
              { label: "Collected revenue", value: formatMoney(data.metrics.collected_revenue, data.currency) },
              { label: "Orders", value: String(data.metrics.orders) },
              { label: "Outstanding balance", value: formatMoney(data.metrics.outstanding_invoice_balance, data.currency) },
              { label: "Customers", value: String(data.metrics.customers) },
              { label: "Products", value: String(data.metrics.products) },
              { label: "Low stock", value: String(data.metrics.low_stock_products) },
            ]}
          />

          <ReportChart
            title="Collected revenue over the last 30 days"
            data={data.revenue_trend}
            dataKey="collected"
            currency={data.currency}
          />

          <motion.div
            className="grid gap-4 lg:grid-cols-2"
            initial={reduceMotion ? false : "hidden"}
            animate="visible"
            variants={reduceMotion ? undefined : fadeUp}
          >
            <RecentOrdersCard orders={data.recent_orders} canReadOrders={canReadOrders} />
            <InventoryAlertsCard alerts={data.inventory_alerts} canReadInventory={canReadInventory} />
          </motion.div>

          {data.metrics.low_stock_products > 0 && (
            <p className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
              <AlertTriangle className="h-3.5 w-3.5" /> {data.metrics.low_stock_products} product(s) need restocking.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
