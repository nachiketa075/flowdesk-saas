"""The single source of truth for what each role can do.

`PERMISSIONS` is seeded into the `permissions` table; `ROLE_PERMISSIONS` is seeded
into `role_permissions`. At runtime, permission checks read from an in-memory
cache (see app.services.permission_service) built from that table, so editing
role grants later only requires a data change, not a code change.
"""

from enum import StrEnum


class RoleName(StrEnum):
    OWNER = "OWNER"
    ADMIN = "ADMIN"
    MANAGER = "MANAGER"
    EMPLOYEE = "EMPLOYEE"


# (code, description)
PERMISSIONS: list[tuple[str, str]] = [
    ("dashboard:read", "View dashboard analytics"),
    ("customers:read", "View customers"),
    ("customers:create", "Create customers"),
    ("customers:update", "Edit customers"),
    ("customers:delete", "Delete customers"),
    ("products:read", "View products"),
    ("products:create", "Create products"),
    ("products:update", "Edit products"),
    ("products:delete", "Delete products"),
    ("categories:read", "View categories"),
    ("categories:create", "Create categories"),
    ("categories:update", "Edit categories"),
    ("categories:delete", "Delete categories"),
    ("suppliers:read", "View suppliers"),
    ("suppliers:create", "Create suppliers"),
    ("suppliers:update", "Edit suppliers"),
    ("suppliers:delete", "Delete suppliers"),
    ("purchase_orders:read", "View purchase orders"),
    ("purchase_orders:create", "Create purchase orders"),
    ("purchase_orders:update", "Edit purchase orders"),
    ("purchase_orders:receive", "Receive goods against a purchase order"),
    ("purchase_orders:cancel", "Cancel purchase orders"),
    ("inventory:read", "View inventory transactions"),
    ("inventory:create", "Record stock received/adjusted/returned"),
    ("inventory:update", "Adjust inventory records"),
    ("orders:read", "View orders"),
    ("orders:create", "Create orders"),
    ("orders:update", "Edit orders"),
    ("orders:delete", "Cancel/delete orders"),
    ("orders:update_status", "Update order status"),
    ("quotations:read", "View quotations"),
    ("quotations:create", "Create quotations"),
    ("quotations:update", "Edit quotations"),
    ("quotations:convert", "Convert quotations to orders"),
    ("payments:read", "View payments"),
    ("payments:create", "Record payments"),
    ("payments:update", "Edit payments"),
    ("expenses:read", "View expenses"),
    ("expenses:create", "Create expenses"),
    ("expenses:update", "Edit expenses"),
    ("expenses:delete", "Delete expenses"),
    ("invoices:read", "View invoices"),
    ("invoices:create", "Generate invoices"),
    ("invoices:update", "Edit invoices"),
    ("invoices:issue", "Issue invoices"),
    ("invoices:cancel", "Cancel invoices"),
    ("reports:read", "View reports"),
    ("reports:export", "Export reports (CSV/PDF)"),
    ("notifications:read", "View notifications"),
    ("users:read", "View business users"),
    ("users:create", "Invite/create users"),
    ("users:update", "Edit users"),
    ("users:delete", "Deactivate/delete users"),
    ("roles:read", "View roles and permissions"),
    ("roles:update", "Edit role permissions"),
    ("settings:read", "View business settings"),
    ("settings:update", "Edit business settings"),
    ("audit_logs:read", "View audit logs"),
]

ALL_PERMISSION_CODES: list[str] = [code for code, _ in PERMISSIONS]

_CATALOG = {
    "customers": ["read", "create", "update", "delete"],
    "products": ["read", "create", "update", "delete"],
    "categories": ["read", "create", "update", "delete"],
    "suppliers": ["read", "create", "update", "delete"],
    "purchase_orders": ["read", "create", "update", "receive", "cancel"],
    "inventory": ["read", "create", "update"],
    "orders": ["read", "create", "update", "delete", "update_status"],
    "quotations": ["read", "create", "update", "convert"],
    "payments": ["read", "create", "update"],
    "expenses": ["read", "create", "update", "delete"],
    "invoices": ["read", "create", "update", "issue", "cancel"],
    "reports": ["read", "export"],
    "notifications": ["read"],
}


def _codes(resource: str, actions: list[str]) -> list[str]:
    return [f"{resource}:{action}" for action in actions]


ROLE_PERMISSIONS: dict[RoleName, list[str]] = {
    RoleName.OWNER: ALL_PERMISSION_CODES,
    RoleName.ADMIN: [
        "dashboard:read",
        *_codes("customers", _CATALOG["customers"]),
        *_codes("products", _CATALOG["products"]),
        *_codes("categories", _CATALOG["categories"]),
        *_codes("suppliers", _CATALOG["suppliers"]),
        *_codes("purchase_orders", _CATALOG["purchase_orders"]),
        *_codes("inventory", _CATALOG["inventory"]),
        *_codes("orders", _CATALOG["orders"]),
        *_codes("quotations", _CATALOG["quotations"]),
        *_codes("payments", _CATALOG["payments"]),
        *_codes("expenses", _CATALOG["expenses"]),
        *_codes("invoices", _CATALOG["invoices"]),
        *_codes("reports", _CATALOG["reports"]),
        "notifications:read",
        "audit_logs:read",
    ],
    RoleName.MANAGER: [
        "dashboard:read",
        "customers:read",
        "customers:create",
        "customers:update",
        "products:read",
        "categories:read",
        "suppliers:read",
        *_codes("purchase_orders", _CATALOG["purchase_orders"]),
        "inventory:read",
        "inventory:create",
        "inventory:update",
        *_codes("orders", _CATALOG["orders"]),
        *_codes("quotations", _CATALOG["quotations"]),
        "payments:read",
        "payments:create",
        *_codes("expenses", _CATALOG["expenses"]),
        "invoices:read",
        "reports:read",
        "reports:export",
        "notifications:read",
    ],
    RoleName.EMPLOYEE: [
        "products:read",
        "customers:read",
        "orders:read",
        "orders:create",
        "orders:update_status",
        "notifications:read",
    ],
}
