import uuid

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models.customer import Customer
from app.models.expense import Expense
from app.models.invoice import Invoice
from app.models.order import Order
from app.models.product import Product
from app.models.purchase_order import PurchaseOrder
from app.models.quotation import Quotation
from app.models.supplier import Supplier
from app.models.user import User
from app.schemas.search import SearchResponse, SearchResultItem, SearchResultType
from app.services.permission_service import role_has_permission

MIN_QUERY_LENGTH = 2
RESULT_LIMIT = 5


class SearchService:
    """Small, deliberately dumb fan-out across the existing tables rather than
    a shared search index: each query is a bounded, indexed ILIKE lookup, so
    this stays fast without introducing any new search infrastructure."""

    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id

    def search(self, query: str, actor: User) -> SearchResponse:
        term = query.strip()
        empty = SearchResponse(
            customers=[], products=[], orders=[], invoices=[], suppliers=[],
            quotations=[], expenses=[], purchase_orders=[],
        )
        if len(term) < MIN_QUERY_LENGTH:
            return empty

        pattern = f"%{term}%"
        role = actor.role.name

        return SearchResponse(
            customers=self._search_customers(pattern) if role_has_permission(role, "customers:read") else [],
            products=self._search_products(pattern) if role_has_permission(role, "products:read") else [],
            orders=self._search_orders(pattern) if role_has_permission(role, "orders:read") else [],
            invoices=self._search_invoices(pattern) if role_has_permission(role, "invoices:read") else [],
            suppliers=self._search_suppliers(pattern) if role_has_permission(role, "suppliers:read") else [],
            quotations=self._search_quotations(pattern) if role_has_permission(role, "quotations:read") else [],
            expenses=self._search_expenses(pattern) if role_has_permission(role, "expenses:read") else [],
            purchase_orders=self._search_purchase_orders(pattern) if role_has_permission(role, "purchase_orders:read") else [],
        )

    def _search_customers(self, pattern: str) -> list[SearchResultItem]:
        rows = self.db.execute(
            select(Customer)
            .where(
                Customer.business_id == self.business_id,
                or_(Customer.name.ilike(pattern), Customer.email.ilike(pattern), Customer.phone.ilike(pattern)),
            )
            .order_by(Customer.name)
            .limit(RESULT_LIMIT)
        ).scalars().all()
        return [
            SearchResultItem(id=c.id, type=SearchResultType.CUSTOMER, label=c.name, secondary=c.email or c.phone)
            for c in rows
        ]

    def _search_products(self, pattern: str) -> list[SearchResultItem]:
        rows = self.db.execute(
            select(Product)
            .where(
                Product.business_id == self.business_id,
                or_(Product.name.ilike(pattern), Product.sku.ilike(pattern)),
            )
            .order_by(Product.name)
            .limit(RESULT_LIMIT)
        ).scalars().all()
        return [
            SearchResultItem(id=p.id, type=SearchResultType.PRODUCT, label=p.name, secondary=p.sku)
            for p in rows
        ]

    def _search_orders(self, pattern: str) -> list[SearchResultItem]:
        rows = self.db.execute(
            select(Order, Customer.name)
            .join(Customer, Customer.id == Order.customer_id)
            .where(
                Order.business_id == self.business_id,
                or_(Order.order_number.ilike(pattern), Customer.name.ilike(pattern)),
            )
            .order_by(Order.created_at.desc())
            .limit(RESULT_LIMIT)
        ).all()
        return [
            SearchResultItem(id=order.id, type=SearchResultType.ORDER, label=order.order_number, secondary=customer_name)
            for order, customer_name in rows
        ]

    def _search_invoices(self, pattern: str) -> list[SearchResultItem]:
        rows = self.db.execute(
            select(Invoice)
            .where(
                Invoice.business_id == self.business_id,
                or_(Invoice.invoice_number.ilike(pattern), Invoice.customer_name.ilike(pattern)),
            )
            .order_by(Invoice.invoice_date.desc())
            .limit(RESULT_LIMIT)
        ).scalars().all()
        return [
            SearchResultItem(
                id=i.id, type=SearchResultType.INVOICE, label=i.invoice_number, secondary=i.customer_name,
                amount=i.total, currency=i.currency,
            )
            for i in rows
        ]

    def _search_suppliers(self, pattern: str) -> list[SearchResultItem]:
        rows = self.db.execute(
            select(Supplier)
            .where(
                Supplier.business_id == self.business_id,
                or_(Supplier.name.ilike(pattern), Supplier.company.ilike(pattern), Supplier.email.ilike(pattern)),
            )
            .order_by(Supplier.name)
            .limit(RESULT_LIMIT)
        ).scalars().all()
        return [
            SearchResultItem(id=s.id, type=SearchResultType.SUPPLIER, label=s.name, secondary=s.city or s.company)
            for s in rows
        ]

    def _search_quotations(self, pattern: str) -> list[SearchResultItem]:
        rows = self.db.execute(
            select(Quotation, Customer.name)
            .join(Customer, Customer.id == Quotation.customer_id)
            .where(
                Quotation.business_id == self.business_id,
                or_(Quotation.quotation_number.ilike(pattern), Customer.name.ilike(pattern)),
            )
            .order_by(Quotation.created_at.desc())
            .limit(RESULT_LIMIT)
        ).all()
        return [
            SearchResultItem(
                id=quotation.id, type=SearchResultType.QUOTATION, label=quotation.quotation_number,
                secondary=customer_name, amount=quotation.total, currency=quotation.currency,
            )
            for quotation, customer_name in rows
        ]

    def _search_expenses(self, pattern: str) -> list[SearchResultItem]:
        rows = self.db.execute(
            select(Expense)
            .where(
                Expense.business_id == self.business_id,
                or_(
                    Expense.expense_number.ilike(pattern),
                    Expense.description.ilike(pattern),
                    Expense.reference_number.ilike(pattern),
                ),
            )
            .order_by(Expense.expense_date.desc())
            .limit(RESULT_LIMIT)
        ).scalars().all()
        return [
            SearchResultItem(
                id=e.id, type=SearchResultType.EXPENSE, label=e.expense_number, secondary=e.description,
                amount=e.amount, currency=e.currency,
            )
            for e in rows
        ]

    def _search_purchase_orders(self, pattern: str) -> list[SearchResultItem]:
        rows = self.db.execute(
            select(PurchaseOrder, Supplier.name)
            .join(Supplier, Supplier.id == PurchaseOrder.supplier_id)
            .where(
                PurchaseOrder.business_id == self.business_id,
                or_(PurchaseOrder.purchase_order_number.ilike(pattern), Supplier.name.ilike(pattern)),
            )
            .order_by(PurchaseOrder.created_at.desc())
            .limit(RESULT_LIMIT)
        ).all()
        return [
            SearchResultItem(
                id=po.id, type=SearchResultType.PURCHASE_ORDER, label=po.purchase_order_number,
                secondary=supplier_name, amount=po.total, currency=po.currency,
            )
            for po, supplier_name in rows
        ]
