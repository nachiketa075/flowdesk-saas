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
    ("inventory:read", "View inventory transactions"),
    ("inventory:create", "Record stock received/adjusted/returned"),
    ("inventory:update", "Adjust inventory records"),
    ("orders:read", "View orders"),
    ("orders:create", "Create orders"),
    ("orders:update", "Edit orders"),
    ("orders:delete", "Cancel/delete orders"),
    ("orders:update_status", "Update order status"),
    ("payments:read", "View payments"),
    ("payments:create", "Record payments"),
    ("payments:update", "Edit payments"),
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
    "inventory": ["read", "create", "update"],
    "orders": ["read", "create", "update", "delete", "update_status"],
    "payments": ["read", "create", "update"],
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
        *_codes("inventory", _CATALOG["inventory"]),
        *_codes("orders", _CATALOG["orders"]),
        *_codes("payments", _CATALOG["payments"]),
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
        "inventory:read",
        "inventory:create",
        "inventory:update",
        *_codes("orders", _CATALOG["orders"]),
        "payments:read",
        "payments:create",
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
