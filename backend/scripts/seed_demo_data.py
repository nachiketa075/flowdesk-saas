"""Seeds one realistic demo business (Apex Jewellery Pvt Ltd) with customers,
suppliers, products, orders, quotations, invoices, payments, expenses, and
purchase orders spanning a variety of lifecycle states -- for client demos
and manual QA, not automated tests.

Every record is created through the same domain services the API uses
(OrderService, QuotationService, InvoiceService, ...), never raw SQL inserts,
so the seeded data obeys the same business rules (numbering, Decimal-safe
totals, stock movements, status transitions) real usage would produce.

DEMO / DEV ONLY -- never invoked automatically (no Dockerfile/startup hook
calls this). Run manually when you want demo data:

    python -m scripts.seed_demo_data

Idempotent at the business level: if the demo owner's email already has an
account, the script prints a message and exits without creating a duplicate
business or touching any other tenant's data.

Credentials: override with the DEMO_OWNER_EMAIL / DEMO_OWNER_PASSWORD
environment variables; otherwise falls back to a fixed local-only default
(printed at the end -- never assume this password protects anything real).

Dates: every explicit date field (invoice_date, expense_date) is pinned to
one UTC "today" computed once at the top of this script, rather than calling
date.today() (local time) repeatedly throughout. This is a workaround, not a
fix, for a known pre-existing bug where invoice_date defaults to local time
while the Reports date-range resolver uses UTC -- pinning to UTC here keeps
seeded data reliably inside "this month" report windows regardless of which
side of that skew the machine's clock happens to be on when this runs.

Safe to run against a local/dev/staging database. Do NOT run this against a
real customer's production database.
"""

import os
import sys
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select

from app.core.database import SessionLocal
from app.models.order import OrderStatus
from app.models.payment import PaymentMethod, PaymentRecordStatus
from app.models.quotation import QuotationStatus
from app.models.user import User
from app.schemas.auth import RegisterRequest
from app.schemas.business import BusinessSettingsUpdateRequest
from app.schemas.customer import CustomerCreateRequest
from app.schemas.expense import ExpenseCreateRequest
from app.schemas.invoice import InvoiceCreateRequest
from app.schemas.order import OrderCreateRequest, OrderItemCreateRequest
from app.schemas.payment import PaymentCreateRequest
from app.schemas.product import ProductCreateRequest
from app.schemas.purchase_order import (
    PurchaseOrderCreateRequest,
    PurchaseOrderItemCreateRequest,
    ReceiveGoodsLineRequest,
    ReceiveGoodsRequest,
)
from app.schemas.quotation import QuotationCreateRequest, QuotationItemCreateRequest
from app.schemas.supplier import SupplierCreateRequest
from app.services.auth_service import AuthService
from app.services.business_settings_service import BusinessSettingsService
from app.services.customer_service import CustomerService
from app.services.expense_service import ExpenseService
from app.services.invoice_service import InvoiceService
from app.services.order_service import OrderService
from app.services.payment_service import PaymentService
from app.services.product_service import ProductService
from app.services.purchase_order_service import PurchaseOrderService
from app.services.quotation_service import QuotationService
from app.services.supplier_service import SupplierService

OWNER_EMAIL = os.environ.get("DEMO_OWNER_EMAIL", "owner@apexjewellery.demo")
OWNER_PASSWORD = os.environ.get("DEMO_OWNER_PASSWORD", "Demo@1234")

# Pinned once, in UTC, so every date field this script sets explicitly agrees
# with how the Reports module computes "today" -- see module docstring.
SEED_TODAY = datetime.now(timezone.utc).date()


def seed_demo_data() -> None:
    db = SessionLocal()
    try:
        existing = db.execute(select(User).where(User.email == OWNER_EMAIL)).scalar_one_or_none()
        if existing is not None:
            print(f"Demo business already exists (owner {OWNER_EMAIL} found). Skipping -- nothing changed.")
            return

        # --- Business + owner -------------------------------------------------
        owner, _refresh_token = AuthService(db).register_business(
            RegisterRequest(
                business_name="Apex Jewellery Pvt Ltd",
                full_name="Apex Demo Owner",
                email=OWNER_EMAIL,
                password=OWNER_PASSWORD,
            ),
            ip_address=None,
        )
        business_id = owner.business_id
        BusinessSettingsService(db, business_id).update(
            BusinessSettingsUpdateRequest(
                legal_name="Apex Jewellery Private Limited",
                email="contact@apexjewellery.demo",
                phone="9821000000",
                address="14 Zaveri Bazaar",
                city="Mumbai",
                state="Maharashtra",
                country="India",
                postal_code="400002",
                tax_id="27APXJE1234F1Z5",
                currency="INR",
                default_tax_rate=3.0,
            ),
            owner,
        )
        print(f"Business created: Apex Jewellery Pvt Ltd (owner: {OWNER_EMAIL})")

        # --- Suppliers -----------------------------------------------------
        supplier_svc = SupplierService(db, business_id)
        gemstone_traders = supplier_svc.create(
            SupplierCreateRequest(name="Gemstone Traders", city="Jaipur", state="Rajasthan", country="India", email="sales@gemstonetraders.demo", phone="9414000001"),
            owner,
        )
        goldline_supplies = supplier_svc.create(
            SupplierCreateRequest(name="Goldline Supplies", city="Surat", state="Gujarat", country="India", email="sales@goldlinesupplies.demo", phone="9825000002"),
            owner,
        )
        print("Suppliers: Gemstone Traders, Goldline Supplies")

        # --- Products --------------------------------------------------------
        product_svc = ProductService(db, business_id)
        diamond_ring = product_svc.create(
            ProductCreateRequest(sku="DR-001", name="Diamond Ring", cost_price=Decimal("45000.00"), selling_price=Decimal("65000.00"), current_stock=8, minimum_stock=2, unit="pcs", supplier_id=gemstone_traders.id),
            owner,
        )
        gold_bracelet = product_svc.create(
            ProductCreateRequest(sku="GB-001", name="Gold Bracelet", cost_price=Decimal("38000.00"), selling_price=Decimal("52000.00"), current_stock=12, minimum_stock=3, unit="pcs", supplier_id=goldline_supplies.id),
            owner,
        )
        emerald_pendant = product_svc.create(
            ProductCreateRequest(sku="EP-001", name="Emerald Pendant", cost_price=Decimal("22000.00"), selling_price=Decimal("32000.00"), current_stock=6, minimum_stock=2, unit="pcs", supplier_id=gemstone_traders.id),
            owner,
        )
        silver_chain = product_svc.create(
            ProductCreateRequest(sku="SC-001", name="Silver Chain", cost_price=Decimal("1800.00"), selling_price=Decimal("2800.00"), current_stock=40, minimum_stock=10, unit="pcs", supplier_id=goldline_supplies.id),
            owner,
        )
        print("Products: Diamond Ring, Gold Bracelet, Emerald Pendant, Silver Chain")

        # --- Customers -------------------------------------------------------
        customer_svc = CustomerService(db, business_id)
        rahul_jewellers = customer_svc.create(
            CustomerCreateRequest(name="Rahul Jewellers", email="accounts@rahuljewellers.demo", phone="9820000001", city="Mumbai", state="Maharashtra", country="India"),
            owner,
        )
        mehta_gold_house = customer_svc.create(
            CustomerCreateRequest(name="Mehta Gold House", email="accounts@mehtagoldhouse.demo", phone="9825000003", city="Surat", state="Gujarat", country="India"),
            owner,
        )
        royal_gems = customer_svc.create(
            CustomerCreateRequest(name="Royal Gems", email="accounts@royalgems.demo", phone="9414000004", city="Jaipur", state="Rajasthan", country="India"),
            owner,
        )
        print("Customers: Rahul Jewellers, Mehta Gold House, Royal Gems")

        # --- Orders (5 orders spanning every non-terminal status) -------------
        order_svc = OrderService(db, business_id)

        order_pending = order_svc.create_order(
            OrderCreateRequest(customer_id=rahul_jewellers.id, items=[OrderItemCreateRequest(product_id=diamond_ring.id, quantity=2)]),
            owner,
        )  # left PENDING

        order_confirmed = order_svc.create_order(
            OrderCreateRequest(customer_id=mehta_gold_house.id, items=[OrderItemCreateRequest(product_id=gold_bracelet.id, quantity=3)]),
            owner,
        )
        order_svc.confirm_order(order_confirmed.id, owner)  # -> CONFIRMED

        order_processing = order_svc.create_order(
            OrderCreateRequest(customer_id=royal_gems.id, items=[
                OrderItemCreateRequest(product_id=emerald_pendant.id, quantity=1),
                OrderItemCreateRequest(product_id=silver_chain.id, quantity=2),
            ]),
            owner,
        )
        order_svc.confirm_order(order_processing.id, owner)
        order_svc.update_status(order_processing.id, OrderStatus.PROCESSING, owner)

        order_shipped = order_svc.create_order(
            OrderCreateRequest(customer_id=rahul_jewellers.id, items=[OrderItemCreateRequest(product_id=silver_chain.id, quantity=5)]),
            owner,
        )
        order_svc.confirm_order(order_shipped.id, owner)
        order_svc.update_status(order_shipped.id, OrderStatus.PROCESSING, owner)
        order_svc.update_status(order_shipped.id, OrderStatus.SHIPPED, owner)

        order_delivered = order_svc.create_order(
            OrderCreateRequest(customer_id=mehta_gold_house.id, items=[OrderItemCreateRequest(product_id=diamond_ring.id, quantity=1)]),
            owner,
        )
        order_svc.confirm_order(order_delivered.id, owner)
        order_svc.update_status(order_delivered.id, OrderStatus.PROCESSING, owner)
        order_svc.update_status(order_delivered.id, OrderStatus.SHIPPED, owner)
        order_svc.update_status(order_delivered.id, OrderStatus.DELIVERED, owner)

        print("Orders: 1 pending, 1 confirmed, 1 processing, 1 shipped, 1 delivered")

        # --- Quotations (draft, accepted, converted) --------------------------
        quotation_svc = QuotationService(db, business_id)

        quotation_svc.create_quotation(
            QuotationCreateRequest(customer_id=royal_gems.id, items=[QuotationItemCreateRequest(product_id=diamond_ring.id, quantity=1)]),
            owner,
        )  # left DRAFT

        quotation_accepted = quotation_svc.create_quotation(
            QuotationCreateRequest(customer_id=rahul_jewellers.id, items=[QuotationItemCreateRequest(product_id=gold_bracelet.id, quantity=2)]),
            owner,
        )
        quotation_svc.update_status(quotation_accepted.id, QuotationStatus.SENT, owner)
        quotation_svc.update_status(quotation_accepted.id, QuotationStatus.ACCEPTED, owner)  # eligible for conversion, left as-is

        quotation_to_convert = quotation_svc.create_quotation(
            QuotationCreateRequest(customer_id=mehta_gold_house.id, items=[QuotationItemCreateRequest(product_id=emerald_pendant.id, quantity=3)]),
            owner,
        )
        quotation_svc.update_status(quotation_to_convert.id, QuotationStatus.SENT, owner)
        quotation_svc.update_status(quotation_to_convert.id, QuotationStatus.ACCEPTED, owner)
        order_from_quotation = quotation_svc.convert_to_order(quotation_to_convert.id, owner)

        print("Quotations: 1 draft, 1 accepted (ready to convert), 1 converted to an order")

        # --- Invoices (issued, paid, overdue, partially paid) -----------------
        invoice_svc = InvoiceService(db, business_id)
        payment_svc = PaymentService(db, business_id)

        invoice_issued = invoice_svc.create_from_order(
            InvoiceCreateRequest(order_id=order_confirmed.id, invoice_date=SEED_TODAY, due_date=SEED_TODAY + timedelta(days=30)),
            owner,
        )
        invoice_svc.issue_invoice(invoice_issued.id, owner)  # left ISSUED, unpaid

        invoice_to_pay = invoice_svc.create_from_order(
            InvoiceCreateRequest(order_id=order_shipped.id, invoice_date=SEED_TODAY, due_date=SEED_TODAY + timedelta(days=30)),
            owner,
        )
        invoice_to_pay = invoice_svc.issue_invoice(invoice_to_pay.id, owner)
        payment_svc.record_payment(
            PaymentCreateRequest(order_id=order_shipped.id, amount=invoice_to_pay.total, method=PaymentMethod.BANK_TRANSFER, status=PaymentRecordStatus.COMPLETED),
            owner,
        )  # -> PAID

        overdue_invoice_date = SEED_TODAY - timedelta(days=45)
        overdue_due_date = SEED_TODAY - timedelta(days=15)
        invoice_overdue = invoice_svc.create_from_order(
            InvoiceCreateRequest(order_id=order_delivered.id, invoice_date=overdue_invoice_date, due_date=overdue_due_date),
            owner,
        )
        invoice_svc.issue_invoice(invoice_overdue.id, owner)  # due date already passed -> OVERDUE

        invoice_partial = invoice_svc.create_from_order(
            InvoiceCreateRequest(order_id=order_from_quotation.id, invoice_date=SEED_TODAY, due_date=SEED_TODAY + timedelta(days=30)),
            owner,
        )
        invoice_partial = invoice_svc.issue_invoice(invoice_partial.id, owner)
        half_payment = (Decimal(invoice_partial.total) / 2).quantize(Decimal("0.01"))
        payment_svc.record_payment(
            PaymentCreateRequest(order_id=order_from_quotation.id, amount=half_payment, method=PaymentMethod.CASH, status=PaymentRecordStatus.COMPLETED),
            owner,
        )  # -> PARTIALLY_PAID

        # A third, smaller payment against a processing order with no invoice
        # yet -- shows a payment can exist ahead of invoicing.
        payment_svc.record_payment(
            PaymentCreateRequest(order_id=order_processing.id, amount=Decimal("5000.00"), method=PaymentMethod.ONLINE, status=PaymentRecordStatus.COMPLETED),
            owner,
        )

        print("Invoices: 1 issued (unpaid), 1 paid, 1 overdue, 1 partially paid")
        print("Payments: 3 recorded (full, partial, and an advance ahead of invoicing)")

        # --- Expenses ----------------------------------------------------------
        expense_svc = ExpenseService(db, business_id)
        expense_svc.create_expense(
            ExpenseCreateRequest(category="RENT", description="Shop rent - Zaveri Bazaar", amount=Decimal("45000.00"), expense_date=SEED_TODAY - timedelta(days=5), payment_method=PaymentMethod.BANK_TRANSFER, reference_number="RENT-SEP"),
            owner,
        )
        expense_svc.create_expense(
            ExpenseCreateRequest(category="SOFTWARE", description="FlowDesk subscription", amount=Decimal("2999.00"), expense_date=SEED_TODAY - timedelta(days=3), payment_method=PaymentMethod.CARD),
            owner,
        )
        expense_svc.create_expense(
            ExpenseCreateRequest(category="TRAVEL", description="Jaipur sourcing trip", amount=Decimal("8500.00"), expense_date=SEED_TODAY - timedelta(days=10), payment_method=PaymentMethod.CASH, reference_number="TRV-014"),
            owner,
        )
        print("Expenses: Rent, Software, Travel")

        # --- Purchase orders (draft, ordered, partially received) --------------
        po_svc = PurchaseOrderService(db, business_id)

        po_svc.create_purchase_order(
            PurchaseOrderCreateRequest(supplier_id=gemstone_traders.id, items=[PurchaseOrderItemCreateRequest(product_id=diamond_ring.id, quantity_ordered=10)]),
            owner,
        )  # left DRAFT

        po_ordered = po_svc.create_purchase_order(
            PurchaseOrderCreateRequest(supplier_id=goldline_supplies.id, items=[PurchaseOrderItemCreateRequest(product_id=gold_bracelet.id, quantity_ordered=20)]),
            owner,
        )
        po_svc.mark_ordered(po_ordered.id, owner)  # left ORDERED

        po_partial = po_svc.create_purchase_order(
            PurchaseOrderCreateRequest(supplier_id=gemstone_traders.id, items=[PurchaseOrderItemCreateRequest(product_id=emerald_pendant.id, quantity_ordered=15)]),
            owner,
        )
        po_partial = po_svc.mark_ordered(po_partial.id, owner)
        po_svc.receive_goods(
            po_partial.id,
            ReceiveGoodsRequest(items=[ReceiveGoodsLineRequest(item_id=po_partial.items[0].id, quantity=8)]),
            owner,
        )  # -> PARTIALLY_RECEIVED, and increases Emerald Pendant stock by 8

        print("Purchase orders: 1 draft, 1 ordered, 1 partially received (stock increased on receipt)")

        print("\nDemo data ready")
        print("Business: Apex Jewellery Pvt Ltd")
        print(f"Owner email: {OWNER_EMAIL}")
        print("Customers: 3")
        print("Suppliers: 2")
        print("Products: 4")
        print("Quotations: 3 (1 draft, 1 accepted, 1 converted)")
        print("Orders: 6 (5 created directly + 1 from the converted quotation)")
        print("Invoices: 4 (issued, paid, overdue, partially paid)")
        print("Payments: 3")
        print("Expenses: 3")
        print("Purchase Orders: 3 (1 draft, 1 ordered, 1 partially received)")
        print(f"\n[DEMO/DEV ONLY] Password for {OWNER_EMAIL}: {OWNER_PASSWORD}")
        print("This is a fixed local-only default (override via DEMO_OWNER_EMAIL / DEMO_OWNER_PASSWORD).")
        print("Never assume it protects anything real -- do not reuse it anywhere but a demo/dev database.")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    try:
        seed_demo_data()
    except Exception as exc:  # noqa: BLE001 -- top-level script entry point
        print(f"\nSeeding failed: {exc}", file=sys.stderr)
        sys.exit(1)
