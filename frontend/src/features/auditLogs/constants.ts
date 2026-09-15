// Fixed sets mirroring the action/entity_type strings actually written by
// backend services (app/services/*.py via AuditService.log). There is no
// "list valid actions" endpoint, so these are kept in sync by hand -- if a
// backend service starts logging a new action/entity_type, add it here too.
export const AUDIT_ACTIONS = [
  "register", "login", "logout", "change_password", "reset_password",
  "create_customer", "update_customer", "delete_customer",
  "create_product", "update_product", "delete_product",
  "create_category", "update_category", "delete_category",
  "create_supplier", "update_supplier", "delete_supplier",
  "create_order", "update_order", "confirm_order", "update_order_status",
  "create_invoice", "update_invoice", "update_invoice_status",
  "record_payment", "update_payment",
  "adjust_inventory",
  "update_business_settings",
  "create_user", "update_user", "deactivate_user",
] as const;

export const AUDIT_ENTITY_TYPES = [
  "business", "user", "customer", "product", "category", "supplier", "order", "invoice", "payment",
] as const;

export function humanizeAuditLabel(value: string): string {
  const words = value.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

type BadgeVariant = "gray" | "brand" | "green" | "red" | "amber";

export function auditActionVariant(action: string): BadgeVariant {
  if (action === "login" || action === "logout") return "brand";
  if (action.startsWith("create") || action === "register" || action === "confirm_order") return "green";
  if (action.startsWith("delete") || action === "deactivate_user") return "red";
  if (action.startsWith("update") || action.startsWith("adjust") || action.includes("password")) return "amber";
  return "gray";
}
