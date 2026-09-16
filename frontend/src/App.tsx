import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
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
import { AccessRestrictedPage } from "@/pages/AccessRestrictedPage";
import { AboutPage } from "@/pages/AboutPage";
import { ContactPage } from "@/pages/ContactPage";
import { PrivacyPolicyPage } from "@/pages/PrivacyPolicyPage";
import { TermsOfServicePage } from "@/pages/TermsOfServicePage";
import { CustomerDetailPage } from "@/pages/customers/CustomerDetailPage";
import { CustomerStatementPage } from "@/pages/customers/CustomerStatementPage";
import { CustomersPage } from "@/pages/customers/CustomersPage";
import { ExpensesPage } from "@/pages/expenses/ExpensesPage";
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
import { PurchaseOrderDetailPage } from "@/pages/purchaseOrders/PurchaseOrderDetailPage";
import { PurchaseOrdersPage } from "@/pages/purchaseOrders/PurchaseOrdersPage";
import { QuotationDetailPage } from "@/pages/quotations/QuotationDetailPage";
import { QuotationsPage } from "@/pages/quotations/QuotationsPage";
import { ProfilePage } from "@/pages/settings/ProfilePage";
import { BusinessSettingsPage } from "@/pages/settings/BusinessSettingsPage";
import { SupplierDetailPage } from "@/pages/suppliers/SupplierDetailPage";
import { SuppliersPage } from "@/pages/suppliers/SuppliersPage";
import { UsersPage } from "@/pages/users/UsersPage";

const ReportsPage = lazy(() => import("@/pages/reports/ReportsPage").then((module) => ({ default: module.ReportsPage })));
const DashboardPage = lazy(() => import("@/pages/DashboardPage").then((module) => ({ default: module.DashboardPage })));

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
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsOfServicePage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<DashboardLayout />}>
              <Route path="/access-restricted" element={<AccessRestrictedPage />} />
              <Route element={<PermissionRoute permission="dashboard:read" />}>
                <Route path="/dashboard" element={<Suspense fallback={<Skeleton className="h-96" />}><DashboardPage /></Suspense>} />
              </Route>
              <Route path="/settings/profile" element={<ProfilePage />} />

              <Route element={<PermissionRoute permission="customers:read" />}>
                <Route path="/customers" element={<CustomersPage />} />
                <Route path="/customers/:customerId" element={<CustomerDetailPage />} />
                <Route path="/customers/:customerId/statement" element={<CustomerStatementPage />} />
              </Route>

              <Route element={<PermissionRoute permission="products:read" />}>
                <Route path="/products" element={<ProductsPage />} />
                <Route path="/products/:productId" element={<ProductDetailPage />} />
              </Route>

              <Route element={<PermissionRoute permission="suppliers:read" />}>
                <Route path="/suppliers" element={<SuppliersPage />} />
                <Route path="/suppliers/:supplierId" element={<SupplierDetailPage />} />
              </Route>

              <Route element={<PermissionRoute permission="purchase_orders:read" />}>
                <Route path="/purchase-orders" element={<PurchaseOrdersPage />} />
                <Route path="/purchase-orders/:purchaseOrderId" element={<PurchaseOrderDetailPage />} />
              </Route>

              <Route element={<PermissionRoute permission="inventory:read" />}>
                <Route path="/inventory" element={<InventoryPage />} />
              </Route>

              <Route element={<PermissionRoute permission="orders:read" />}>
                <Route path="/orders" element={<OrdersPage />} />
                <Route path="/orders/:orderId" element={<OrderDetailPage />} />
              </Route>

              <Route element={<PermissionRoute permission="quotations:read" />}>
                <Route path="/quotations" element={<QuotationsPage />} />
                <Route path="/quotations/:quotationId" element={<QuotationDetailPage />} />
              </Route>

              <Route element={<PermissionRoute permission="invoices:read" />}>
                <Route path="/invoices" element={<InvoicesPage />} />
                <Route path="/invoices/:invoiceId" element={<InvoiceDetailPage />} />
              </Route>
              <Route element={<PermissionRoute permission="payments:read" />}>
                <Route path="/payments" element={<PaymentsPage />} />
              </Route>
              <Route element={<PermissionRoute permission="expenses:read" />}>
                <Route path="/expenses" element={<ExpensesPage />} />
              </Route>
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
                <Route path="/settings" element={<BusinessSettingsPage />} />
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
