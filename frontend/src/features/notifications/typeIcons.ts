import { AlertCircle, AlertTriangle, Info, ShoppingCart, UserPlus, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { NotificationType } from "@/types/notification";

export const NOTIFICATION_TYPE_ICON: Record<NotificationType, { icon: LucideIcon; className: string }> = {
  LOW_STOCK: { icon: AlertTriangle, className: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400" },
  NEW_ORDER: { icon: ShoppingCart, className: "bg-blue-50 text-brand-600 dark:bg-blue-500/10 dark:text-brand-400" },
  PAYMENT_RECEIVED: { icon: Wallet, className: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" },
  PAYMENT_OVERDUE: { icon: AlertCircle, className: "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400" },
  NEW_CUSTOMER: { icon: UserPlus, className: "bg-blue-50 text-brand-600 dark:bg-blue-500/10 dark:text-brand-400" },
  SYSTEM: { icon: Info, className: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400" },
};
