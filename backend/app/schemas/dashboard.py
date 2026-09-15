import uuid
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel

from app.models.order import OrderStatus


class DashboardPeriod(BaseModel):
    preset: str
    start_date: date
    end_date: date


class DashboardMetrics(BaseModel):
    collected_revenue: Decimal
    orders: int
    customers: int
    products: int
    outstanding_invoice_balance: Decimal
    low_stock_products: int


class RevenueTrendPoint(BaseModel):
    period: datetime
    collected: Decimal


class RecentOrder(BaseModel):
    id: uuid.UUID
    order_number: str
    customer_name: str
    status: OrderStatus
    total: Decimal
    currency: str
    created_at: datetime


class InventoryAlert(BaseModel):
    id: uuid.UUID
    product_name: str
    sku: str
    current_stock: int
    minimum_stock: int
    stock_state: str


class DashboardSummary(BaseModel):
    period: DashboardPeriod
    currency: str
    metrics: DashboardMetrics
    revenue_trend: list[RevenueTrendPoint]
    recent_orders: list[RecentOrder]
    inventory_alerts: list[InventoryAlert]
