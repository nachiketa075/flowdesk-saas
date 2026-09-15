import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PermissionRoute } from "@/layouts/PermissionRoute";
import { CustomersPage } from "@/pages/customers/CustomersPage";
import { CustomerDetailPage } from "@/pages/customers/CustomerDetailPage";
import { ProductsPage } from "@/pages/products/ProductsPage";
import { SuppliersPage } from "@/pages/suppliers/SuppliersPage";
import { InventoryPage } from "@/pages/inventory/InventoryPage";
import { OrdersPage } from "@/pages/orders/OrdersPage";
import { PaymentsPage } from "@/pages/payments/PaymentsPage";

const hasPermission = vi.fn();
const useCustomers = vi.fn();
const useCustomer = vi.fn();
const useCustomerSummary = vi.fn();
const useCustomerOrders = vi.fn();
const useProducts = vi.fn();
const useCategories = vi.fn();
const useOrders = vi.fn();
const useSuppliers = vi.fn();
const useInventoryTransactions = vi.fn();
const usePayments = vi.fn();

vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ hasPermission }) }));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }) }));

vi.mock("@/features/customers/hooks", () => ({
  useCustomers: (...args: unknown[]) => useCustomers(...args),
  useCustomer: (...args: unknown[]) => useCustomer(...args),
  useCustomerSummary: (...args: unknown[]) => useCustomerSummary(...args),
  useCustomerOrders: (...args: unknown[]) => useCustomerOrders(...args),
  useDeleteCustomer: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/features/customers/CustomerFormModal", () => ({ CustomerFormModal: () => null }));

vi.mock("@/features/products/hooks", () => ({
  useProducts: (...args: unknown[]) => useProducts(...args),
  useDeleteProduct: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/features/categories/hooks", () => ({ useCategories: (...args: unknown[]) => useCategories(...args) }));
vi.mock("@/features/categories/ManageCategoriesModal", () => ({ ManageCategoriesModal: () => null }));
vi.mock("@/features/products/ProductFormModal", () => ({ ProductFormModal: () => null }));

vi.mock("@/features/orders/hooks", () => ({ useOrders: (...args: unknown[]) => useOrders(...args) }));
vi.mock("@/features/orders/OrderFormModal", () => ({ OrderFormModal: () => null }));

vi.mock("@/features/suppliers/hooks", () => ({
  useSuppliers: (...args: unknown[]) => useSuppliers(...args),
  useDeleteSupplier: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/features/suppliers/SupplierFormModal", () => ({ SupplierFormModal: () => null }));

vi.mock("@/features/inventory/hooks", () => ({ useInventoryTransactions: (...args: unknown[]) => useInventoryTransactions(...args) }));
vi.mock("@/features/inventory/InventoryAdjustmentModal", () => ({ InventoryAdjustmentModal: () => null }));

vi.mock("@/features/payments/hooks", () => ({ usePayments: (...args: unknown[]) => usePayments(...args) }));
vi.mock("@/features/payments/EditPaymentModal", () => ({ EditPaymentModal: () => null }));

const EMPTY_LIST = { data: { items: [], meta: { page: 1, page_size: 20, total: 0, total_pages: 0 } }, isLoading: false };

const MODULES = [
  {
    name: "Customers", permission: "customers:read", listPath: "/customers", detailPath: "/customers/customer-1",
    ListElement: CustomersPage, DetailElement: CustomerDetailPage,
    heading: "Customers", primeMocks: () => {
      useCustomers.mockReturnValue(EMPTY_LIST);
      useCustomer.mockReturnValue({ data: undefined, isLoading: false, isError: false });
      useCustomerSummary.mockReturnValue({ data: undefined, isLoading: false });
      useCustomerOrders.mockReturnValue({ data: undefined, isLoading: false });
    },
    dataHook: useCustomers,
  },
  {
    name: "Products", permission: "products:read", listPath: "/products", detailPath: undefined,
    ListElement: ProductsPage, DetailElement: undefined,
    heading: "Products", primeMocks: () => {
      useProducts.mockReturnValue(EMPTY_LIST);
      useCategories.mockReturnValue({ data: { items: [] } });
    },
    dataHook: useProducts,
  },
  {
    name: "Suppliers", permission: "suppliers:read", listPath: "/suppliers", detailPath: undefined,
    ListElement: SuppliersPage, DetailElement: undefined,
    heading: "Suppliers", primeMocks: () => {
      useSuppliers.mockReturnValue(EMPTY_LIST);
    },
    dataHook: useSuppliers,
  },
  {
    name: "Inventory", permission: "inventory:read", listPath: "/inventory", detailPath: undefined,
    ListElement: InventoryPage, DetailElement: undefined,
    heading: "Inventory", primeMocks: () => {
      useInventoryTransactions.mockReturnValue(EMPTY_LIST);
      useProducts.mockReturnValue({ data: { items: [] }, isLoading: false });
    },
    dataHook: useInventoryTransactions,
  },
  {
    name: "Orders", permission: "orders:read", listPath: "/orders", detailPath: undefined,
    ListElement: OrdersPage, DetailElement: undefined,
    heading: "Orders", primeMocks: () => {
      useOrders.mockReturnValue(EMPTY_LIST);
    },
    dataHook: useOrders,
  },
  {
    name: "Payments", permission: "payments:read", listPath: "/payments", detailPath: undefined,
    ListElement: PaymentsPage, DetailElement: undefined,
    heading: "Payments", primeMocks: () => {
      usePayments.mockReturnValue(EMPTY_LIST);
    },
    dataHook: usePayments,
  },
];

function renderAt(initialPath: string, module: (typeof MODULES)[number]) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/access-restricted" element={<div>Access restricted</div>} />
        <Route element={<PermissionRoute permission={module.permission} />}>
          <Route path={module.listPath} element={<module.ListElement />} />
          {module.detailPath && module.DetailElement && (
            <Route path={`${module.listPath}/:customerId`} element={<module.DetailElement />} />
          )}
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("route guard consistency for previously-ungated modules", () => {
  beforeEach(() => {
    hasPermission.mockReset();
    useCustomers.mockReset(); useCustomer.mockReset(); useCustomerSummary.mockReset(); useCustomerOrders.mockReset();
    useProducts.mockReset(); useCategories.mockReset(); useOrders.mockReset();
    useSuppliers.mockReset(); useInventoryTransactions.mockReset(); usePayments.mockReset();
  });

  it.each(MODULES.map((module) => [module.name, module]))("denies direct-URL access to %s without its read permission and never fetches its data", (_name, module) => {
    hasPermission.mockReturnValue(false);
    module.primeMocks();
    renderAt(module.listPath, module);

    expect(screen.queryByRole("heading", { name: module.heading })).not.toBeInTheDocument();
    expect(module.dataHook).not.toHaveBeenCalled();
  });

  it.each(MODULES.map((module) => [module.name, module]))("lets a permitted user open %s and fetch its data", (_name, module) => {
    hasPermission.mockReturnValue(true);
    module.primeMocks();
    renderAt(module.listPath, module);

    expect(screen.getByRole("heading", { name: module.heading })).toBeInTheDocument();
    expect(module.dataHook).toHaveBeenCalled();
  });

  it("uses the module's read permission for its detail route too", () => {
    hasPermission.mockReturnValue(false);
    const customers = MODULES[0];
    customers.primeMocks();
    renderAt(customers.detailPath!, customers);

    expect(screen.queryByText(/customer/i, { selector: "h1" })).not.toBeInTheDocument();
    expect(useCustomer).not.toHaveBeenCalled();
  });

  it("redirects a denied module route to another accessible page rather than looping", () => {
    hasPermission.mockImplementation((code: string) => code === "customers:read");
    render(
      <MemoryRouter initialEntries={["/orders"]}>
        <Routes>
          <Route path="/customers" element={<div>Customers landing</div>} />
          <Route path="/access-restricted" element={<div>Access restricted</div>} />
          <Route element={<PermissionRoute permission="orders:read" />}>
            <Route path="/orders" element={<div>Orders page</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Customers landing")).toBeInTheDocument();
  });
});
