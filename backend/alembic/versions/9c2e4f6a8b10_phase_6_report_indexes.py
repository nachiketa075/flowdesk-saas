"""phase 6: reporting query indexes

Revision ID: 9c2e4f6a8b10
Revises: 7b1d9a3c4e5f
"""
from typing import Sequence, Union

from alembic import op


revision: str = "9c2e4f6a8b10"
down_revision: Union[str, None] = "7b1d9a3c4e5f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index("ix_orders_business_created_at", "orders", ["business_id", "created_at"])
    op.create_index("ix_order_items_product_order", "order_items", ["product_id", "order_id"])
    op.create_index("ix_payments_business_paid_at", "payments", ["business_id", "paid_at"])
    op.create_index("ix_invoices_business_invoice_date", "invoices", ["business_id", "invoice_date"])


def downgrade() -> None:
    op.drop_index("ix_invoices_business_invoice_date", table_name="invoices")
    op.drop_index("ix_payments_business_paid_at", table_name="payments")
    op.drop_index("ix_order_items_product_order", table_name="order_items")
    op.drop_index("ix_orders_business_created_at", table_name="orders")
