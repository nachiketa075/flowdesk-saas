"""phase 5: invoices, invoice items, and payment linkage

Revision ID: 7b1d9a3c4e5f
Revises: ecc77cc52c14
"""
from typing import Sequence, Union
import uuid

from alembic import op
import sqlalchemy as sa


revision: str = "7b1d9a3c4e5f"
down_revision: Union[str, None] = "ecc77cc52c14"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    invoice_status = sa.Enum(
        "DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE", "CANCELLED", name="invoice_status"
    )
    op.create_table(
        "invoices",
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("customer_id", sa.Uuid(), nullable=False),
        sa.Column("order_id", sa.Uuid(), nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=True),
        sa.Column("invoice_number", sa.String(length=30), nullable=False),
        sa.Column("status", invoice_status, nullable=False),
        sa.Column("invoice_date", sa.Date(), nullable=False),
        sa.Column("due_date", sa.Date(), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("subtotal", sa.Numeric(12, 2), nullable=False),
        sa.Column("discount", sa.Numeric(12, 2), nullable=False),
        sa.Column("tax", sa.Numeric(12, 2), nullable=False),
        sa.Column("total", sa.Numeric(12, 2), nullable=False),
        sa.Column("amount_paid", sa.Numeric(12, 2), nullable=False),
        sa.Column("balance_due", sa.Numeric(12, 2), nullable=False),
        sa.Column("customer_name", sa.String(length=255), nullable=False),
        sa.Column("customer_email", sa.String(length=255), nullable=True),
        sa.Column("customer_phone", sa.String(length=50), nullable=True),
        sa.Column("customer_company", sa.String(length=255), nullable=True),
        sa.Column("customer_address", sa.String(length=500), nullable=True),
        sa.Column("customer_city", sa.String(length=120), nullable=True),
        sa.Column("customer_state", sa.String(length=120), nullable=True),
        sa.Column("customer_country", sa.String(length=120), nullable=True),
        sa.Column("business_name", sa.String(length=255), nullable=False),
        sa.Column("business_legal_name", sa.String(length=255), nullable=True),
        sa.Column("business_email", sa.String(length=255), nullable=True),
        sa.Column("business_phone", sa.String(length=50), nullable=True),
        sa.Column("business_address", sa.String(length=500), nullable=True),
        sa.Column("business_city", sa.String(length=120), nullable=True),
        sa.Column("business_state", sa.String(length=120), nullable=True),
        sa.Column("business_country", sa.String(length=120), nullable=True),
        sa.Column("business_tax_id", sa.String(length=100), nullable=True),
        sa.Column("notes", sa.String(length=2000), nullable=True),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("due_date >= invoice_date", name="ck_invoices_due_date"),
        sa.CheckConstraint(
            "subtotal >= 0 AND discount >= 0 AND tax >= 0 AND total >= 0", name="ck_invoices_amounts"
        ),
        sa.CheckConstraint("amount_paid >= 0 AND balance_due >= 0", name="ck_invoices_balances"),
        sa.ForeignKeyConstraint(["business_id"], ["businesses.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["customer_id"], ["customers.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["order_id"], ["orders.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_invoices_business_id", "invoices", ["business_id"])
    op.create_index("ix_invoices_customer_id", "invoices", ["customer_id"])
    op.create_index("ix_invoices_order_id", "invoices", ["order_id"])
    op.create_index("ix_invoices_created_by", "invoices", ["created_by"])
    op.create_index("ix_invoices_business_number_unique", "invoices", ["business_id", "invoice_number"], unique=True)
    op.create_index("ix_invoices_business_order_unique", "invoices", ["business_id", "order_id"], unique=True)
    op.create_index("ix_invoices_business_status_date", "invoices", ["business_id", "status", "invoice_date"])

    op.create_table(
        "invoice_items",
        sa.Column("invoice_id", sa.Uuid(), nullable=False),
        sa.Column("product_id", sa.Uuid(), nullable=True),
        sa.Column("item_name", sa.String(length=255), nullable=False),
        sa.Column("description", sa.String(length=2000), nullable=True),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("unit_price", sa.Numeric(12, 2), nullable=False),
        sa.Column("discount", sa.Numeric(12, 2), nullable=False),
        sa.Column("tax", sa.Numeric(12, 2), nullable=False),
        sa.Column("line_total", sa.Numeric(12, 2), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint("quantity > 0", name="ck_invoice_items_quantity"),
        sa.CheckConstraint(
            "unit_price >= 0 AND discount >= 0 AND tax >= 0 AND line_total >= 0",
            name="ck_invoice_items_amounts",
        ),
        sa.ForeignKeyConstraint(["invoice_id"], ["invoices.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["product_id"], ["products.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_invoice_items_invoice_id", "invoice_items", ["invoice_id"])
    op.create_index("ix_invoice_items_product_id", "invoice_items", ["product_id"])

    op.add_column("payments", sa.Column("invoice_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        "fk_payments_invoice_id_invoices", "payments", "invoices", ["invoice_id"], ["id"], ondelete="SET NULL"
    )
    op.create_index("ix_payments_invoice_id", "payments", ["invoice_id"])

    # Existing installations already have roles and the original invoice
    # permissions. Seed the two lifecycle grants here so issue/cancel work as
    # soon as this migration is applied; the normal seed script remains
    # idempotent and is still the source of truth for fresh environments.
    permissions = sa.table(
        "permissions",
        sa.column("id", sa.Uuid()),
        sa.column("code", sa.String()),
        sa.column("description", sa.String()),
    )
    roles = sa.table("roles", sa.column("id", sa.Uuid()), sa.column("name", sa.String()))
    role_permissions = sa.table(
        "role_permissions", sa.column("role_id", sa.Uuid()), sa.column("permission_id", sa.Uuid())
    )
    bind = op.get_bind()
    for code, description in (("invoices:issue", "Issue invoices"), ("invoices:cancel", "Cancel invoices")):
        permission_id = bind.execute(sa.select(permissions.c.id).where(permissions.c.code == code)).scalar_one_or_none()
        if permission_id is None:
            permission_id = uuid.uuid4()
            bind.execute(permissions.insert().values(id=permission_id, code=code, description=description))
        role_ids = bind.execute(sa.select(roles.c.id).where(roles.c.name.in_(["OWNER", "ADMIN"]))).scalars().all()
        for role_id in role_ids:
            exists = bind.execute(
                sa.select(role_permissions.c.role_id).where(
                    role_permissions.c.role_id == role_id,
                    role_permissions.c.permission_id == permission_id,
                )
            ).first()
            if exists is None:
                bind.execute(role_permissions.insert().values(role_id=role_id, permission_id=permission_id))


def downgrade() -> None:
    permissions = sa.table("permissions", sa.column("id", sa.Uuid()), sa.column("code", sa.String()))
    role_permissions = sa.table(
        "role_permissions", sa.column("role_id", sa.Uuid()), sa.column("permission_id", sa.Uuid())
    )
    bind = op.get_bind()
    permission_ids = bind.execute(
        sa.select(permissions.c.id).where(permissions.c.code.in_(["invoices:issue", "invoices:cancel"]))
    ).scalars().all()
    if permission_ids:
        bind.execute(role_permissions.delete().where(role_permissions.c.permission_id.in_(permission_ids)))
        bind.execute(permissions.delete().where(permissions.c.id.in_(permission_ids)))

    op.drop_index("ix_payments_invoice_id", table_name="payments")
    op.drop_constraint("fk_payments_invoice_id_invoices", "payments", type_="foreignkey")
    op.drop_column("payments", "invoice_id")
    op.drop_index("ix_invoice_items_product_id", table_name="invoice_items")
    op.drop_index("ix_invoice_items_invoice_id", table_name="invoice_items")
    op.drop_table("invoice_items")
    op.drop_index("ix_invoices_business_status_date", table_name="invoices")
    op.drop_index("ix_invoices_business_order_unique", table_name="invoices")
    op.drop_index("ix_invoices_business_number_unique", table_name="invoices")
    op.drop_index("ix_invoices_created_by", table_name="invoices")
    op.drop_index("ix_invoices_order_id", table_name="invoices")
    op.drop_index("ix_invoices_customer_id", table_name="invoices")
    op.drop_index("ix_invoices_business_id", table_name="invoices")
    op.drop_table("invoices")
    sa.Enum(name="invoice_status").drop(op.get_bind(), checkfirst=True)
