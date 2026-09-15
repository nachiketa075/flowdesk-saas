from fastapi import APIRouter

from app.api.v1 import (
    audit_logs,
    auth,
    categories,
    customers,
    dashboard,
    expenses,
    health,
    inventory,
    invoices,
    notifications,
    orders,
    payments,
    product_imports,
    products,
    purchase_orders,
    quotations,
    reports,
    search,
    settings,
    suppliers,
    users,
)

api_router = APIRouter(prefix="/api")
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(audit_logs.router)
api_router.include_router(users.router)
api_router.include_router(dashboard.router)
api_router.include_router(categories.router)
api_router.include_router(suppliers.router)
api_router.include_router(customers.router)
api_router.include_router(products.router)
api_router.include_router(product_imports.router)
api_router.include_router(inventory.router)
api_router.include_router(orders.router)
api_router.include_router(purchase_orders.router)
api_router.include_router(quotations.router)
api_router.include_router(invoices.router)
api_router.include_router(payments.router)
api_router.include_router(expenses.router)
api_router.include_router(reports.router)
api_router.include_router(notifications.router)
api_router.include_router(settings.router)
api_router.include_router(search.router)
