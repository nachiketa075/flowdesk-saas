import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Settings } from "lucide-react";

import { PlaceholderPage } from "@/components/ui/PlaceholderPage";
import { ScrollToTop } from "@/components/ScrollToTop";
import { Skeleton } from "@/components/ui/Skeleton";
import { AuthProvider } from "@/context/AuthContext";
import { ToastProvider } from "@/context/ToastContext";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { PermissionRoute } from "@/layouts/PermissionRoute";
import { ProtectedRoute } from "@/layouts/ProtectedRoute";
import { AuditLogsPage } from "@/pages/AuditLogsPage";
import { ForgotPasswordPage } from "@/pages/auth/ForgotPasswordPage";
import { LoginPage } from "@/pages/auth/LoginPage";
import { RegisterPage } from "@/pages/auth/RegisterPage";
import { ResetPasswordPage } from "@/pages/auth/ResetPasswordPage";
import { CustomerDetailPage } from "@/pages/customers/CustomerDetailPage";
import { CustomersPage } from "@/pages/customers/CustomersPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { LandingPage } from "@/pages/LandingPage";
import { InventoryPage } from "@/pages/inventory/InventoryPage";
import { InvoiceDetailPage } from "@/pages/invoices/InvoiceDetailPage";
import { InvoicesPage } from "@/pages/invoices/InvoicesPage";
import { NotificationsPage } from "@/pages/NotificationsPage";
import { OrderDetailPage } from "@/pages/orders/OrderDetailPage";
import { OrdersPage } from "@/pages/orders/OrdersPage";
import { PaymentsPage } from "@/pages/payments/PaymentsPage";
import { ProductDetailPage } from "@/pages/products/ProductDetailPage";
import { ProductsPage } from "@/pages/products/ProductsPage";
import { ProfilePage } from "@/pages/settings/ProfilePage";
import { SupplierDetailPage } from "@/pages/suppliers/SupplierDetailPage";
import { SuppliersPage } from "@/pages/suppliers/SuppliersPage";
import { UsersPage } from "@/pages/users/UsersPage";

const ReportsPage = lazy(() => import("@/pages/reports/ReportsPage").then((module) => ({ default: module.ReportsPage })));

function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/settings/profile" element={<ProfilePage />} />

              <Route path="/customers" element={<CustomersPage />} />
              <Route path="/customers/:customerId" element={<CustomerDetailPage />} />

              <Route path="/products" element={<ProductsPage />} />
              <Route path="/products/:productId" element={<ProductDetailPage />} />

              <Route path="/suppliers" element={<SuppliersPage />} />
              <Route path="/suppliers/:supplierId" element={<SupplierDetailPage />} />

              <Route path="/inventory" element={<InventoryPage />} />

              <Route path="/orders" element={<OrdersPage />} />
              <Route path="/orders/:orderId" element={<OrderDetailPage />} />

              <Route element={<PermissionRoute permission="invoices:read" />}>
                <Route path="/invoices" element={<InvoicesPage />} />
                <Route path="/invoices/:invoiceId" element={<InvoiceDetailPage />} />
              </Route>
              <Route path="/payments" element={<PaymentsPage />} />
              <Route element={<PermissionRoute permission="reports:read" />}>
                <Route path="/reports" element={<Suspense fallback={<Skeleton className="h-96" />}><ReportsPage /></Suspense>} />
              </Route>
              <Route element={<PermissionRoute permission="notifications:read" />}>
                <Route path="/notifications" element={<NotificationsPage />} />
              </Route>

              <Route element={<PermissionRoute permission="users:read" />}>
                <Route path="/users" element={<UsersPage />} />
              </Route>
              <Route element={<PermissionRoute permission="audit_logs:read" />}>
                <Route path="/audit-logs" element={<AuditLogsPage />} />
              </Route>
              <Route element={<PermissionRoute permission="settings:read" />}>
                <Route
                  path="/settings"
                  element={
                    <PlaceholderPage icon={Settings} title="Settings" description="Business settings are coming in a later build phase." />
                  }
                />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </ToastProvider>
  );
}

export { App };
export default App;
