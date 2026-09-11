import {
  BarChart3,
  Bell,
  Boxes,
  ClipboardList,
  FileText,
  LayoutDashboard,
  ScrollText,
  Settings,
  ShoppingCart,
  Truck,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  permission?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard, permission: "dashboard:read" },
  { label: "Customers", path: "/customers", icon: Users, permission: "customers:read" },
  { label: "Products", path: "/products", icon: Boxes, permission: "products:read" },
  { label: "Inventory", path: "/inventory", icon: ClipboardList, permission: "inventory:read" },
  { label: "Orders", path: "/orders", icon: ShoppingCart, permission: "orders:read" },
  { label: "Suppliers", path: "/suppliers", icon: Truck, permission: "suppliers:read" },
  { label: "Invoices", path: "/invoices", icon: FileText, permission: "invoices:read" },
  { label: "Payments", path: "/payments", icon: Wallet, permission: "payments:read" },
  { label: "Reports", path: "/reports", icon: BarChart3, permission: "reports:read" },
  { label: "Notifications", path: "/notifications", icon: Bell, permission: "notifications:read" },
  { label: "Users & Roles", path: "/users", icon: UserCog, permission: "users:read" },
  { label: "Audit Logs", path: "/audit-logs", icon: ScrollText, permission: "audit_logs:read" },
  { label: "Settings", path: "/settings", icon: Settings, permission: "settings:read" },
];
