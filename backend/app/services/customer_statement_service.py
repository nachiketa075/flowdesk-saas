import uuid
from dataclasses import dataclass
from datetime import date, datetime, timezone
from decimal import Decimal
from html import escape
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.models.business import Business
from app.models.customer import Customer
from app.models.invoice import Invoice, InvoiceStatus
from app.models.order import Order
from app.models.payment import Payment, PaymentRecordStatus
from app.repositories.customer_repository import CustomerRepository
from app.services.invoice_calculations import money

# The same "actually invoiced" set already used by the reports module
# (report_repository.ACTIVE_INVOICE_STATUSES) -- draft invoices were never
# issued and cancelled ones were voided, so neither belongs on a statement.
STATEMENT_INVOICE_STATUSES = [
    InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.PAID, InvoiceStatus.OVERDUE,
]


@dataclass
class _Row:
    date: datetime
    type: str
    reference: str
    description: str
    debit: Decimal
    credit: Decimal
    invoice_id: uuid.UUID | None
    order_id: uuid.UUID | None
    sequence: int


def _as_datetime(value: date) -> datetime:
    return datetime(value.year, value.month, value.day, tzinfo=timezone.utc)


class CustomerStatementService:
    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id

    def _get_customer(self, customer_id: uuid.UUID) -> Customer:
        customer = CustomerRepository(self.db, self.business_id).get(customer_id)
        if customer is None:
            raise NotFoundError("Customer not found")
        return customer

    def _build_rows(self, customer_id: uuid.UUID) -> list[_Row]:
        invoices = self.db.execute(
            select(Invoice).where(
                Invoice.business_id == self.business_id,
                Invoice.customer_id == customer_id,
                Invoice.status.in_(STATEMENT_INVOICE_STATUSES),
            )
        ).scalars().all()

        payments = self.db.execute(
            select(Payment, Order.order_number, Invoice.invoice_number)
            .join(Order, Order.id == Payment.order_id)
            .outerjoin(Invoice, Invoice.id == Payment.invoice_id)
            .where(
                Payment.business_id == self.business_id,
                Payment.customer_id == customer_id,
                Payment.status.in_([PaymentRecordStatus.COMPLETED, PaymentRecordStatus.REFUNDED]),
            )
        ).all()

        rows: list[_Row] = []
        sequence = 0
        for invoice in invoices:
            event_date = invoice.issued_at or _as_datetime(invoice.invoice_date)
            rows.append(_Row(
                date=event_date, type="INVOICE_ISSUED", reference=invoice.invoice_number,
                description=f"Invoice {invoice.invoice_number}", debit=invoice.total, credit=Decimal("0.00"),
                invoice_id=invoice.id, order_id=invoice.order_id, sequence=sequence,
            ))
            sequence += 1

        for payment, order_number, invoice_number in payments:
            reference = invoice_number or order_number
            method_label = payment.method.value.replace("_", " ").title()
            # A payment always did happen -- shown once as received. If it has
            # since been refunded, that's a second, later, real event, not a
            # duplicate of the first; together they net to zero, matching
            # order/invoice reconciliation, which already excludes refunded
            # payments from amount_paid entirely.
            rows.append(_Row(
                date=payment.paid_at, type="PAYMENT_RECEIVED", reference=reference,
                description=f"Payment received via {method_label}", debit=Decimal("0.00"), credit=payment.amount,
                invoice_id=payment.invoice_id, order_id=payment.order_id, sequence=sequence,
            ))
            sequence += 1
            if payment.status == PaymentRecordStatus.REFUNDED:
                # Payment has no separate "refunded at" timestamp, so this
                # reuses paid_at -- documented as a known V1 limitation.
                rows.append(_Row(
                    date=payment.paid_at, type="PAYMENT_REFUNDED", reference=reference,
                    description=f"Payment refunded ({method_label})", debit=payment.amount, credit=Decimal("0.00"),
                    invoice_id=payment.invoice_id, order_id=payment.order_id, sequence=sequence,
                ))
                sequence += 1

        rows.sort(key=lambda r: (r.date, r.sequence))
        return rows

    def build(self, customer_id: uuid.UUID, *, page: int = 1, page_size: int = 20) -> dict:
        customer = self._get_customer(customer_id)
        business = self.db.get(Business, self.business_id)
        rows = self._build_rows(customer_id)

        total_invoiced = money(sum((r.debit for r in rows if r.type == "INVOICE_ISSUED"), Decimal("0.00")))
        # Authoritative, already used on the Customer Detail page for this
        # exact customer -- not re-derived here to avoid a second definition.
        _total_paid, outstanding_balance, _order_count = CustomerRepository(self.db, self.business_id).financial_summary(customer_id)

        balance = Decimal("0.00")
        priced_rows = []
        for row in rows:
            balance = money(balance + row.debit - row.credit)
            priced_rows.append({
                "date": row.date, "type": row.type, "reference": row.reference, "description": row.description,
                "debit": row.debit, "credit": row.credit, "balance": balance,
                "invoice_id": row.invoice_id, "order_id": row.order_id,
            })

        total_paid = money(sum((r.credit for r in rows if r.type == "PAYMENT_RECEIVED"), Decimal("0.00"))
                            - sum((r.debit for r in rows if r.type == "PAYMENT_REFUNDED"), Decimal("0.00")))

        total = len(priced_rows)
        offset = (page - 1) * page_size
        page_rows = priced_rows[offset:offset + page_size]

        return {
            "business": business,
            "customer": customer,
            "summary": {
                "total_invoiced": total_invoiced,
                "total_paid": total_paid,
                "outstanding_balance": money(outstanding_balance),
                "currency": business.currency,
            },
            "generated_at": datetime.now(timezone.utc),
            "rows": page_rows,
            "total": total,
        }

    def render_pdf(self, customer_id: uuid.UUID) -> tuple[str, bytes]:
        data = self.build(customer_id, page=1, page_size=10_000)
        business: Business = data["business"]
        customer: Customer = data["customer"]
        summary = data["summary"]
        currency = summary["currency"]

        buffer = BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=16 * mm, leftMargin=16 * mm, topMargin=14 * mm, bottomMargin=14 * mm)
        styles = getSampleStyleSheet()
        story = [
            Paragraph(escape(business.legal_name or business.name), styles["Title"]),
            Paragraph(escape(", ".join(filter(None, [business.address, business.city, business.state, business.country, business.postal_code]))), styles["Normal"]),
            Spacer(1, 8 * mm),
            Paragraph("<b>CUSTOMER STATEMENT</b>", styles["Heading1"]),
            Paragraph(f"Generated {data['generated_at'].date().isoformat()}", styles["Normal"]),
            Spacer(1, 6 * mm),
            Paragraph("<b>Bill To</b>", styles["Heading3"]),
            Paragraph(escape(customer.name), styles["Normal"]),
            Paragraph(escape(", ".join(filter(None, [customer.address, customer.city, customer.state, customer.country]))) or "-", styles["Normal"]),
            Spacer(1, 6 * mm),
            Table(
                [
                    ["Total invoiced", f"{currency} {summary['total_invoiced']:.2f}"],
                    ["Total paid", f"{currency} {summary['total_paid']:.2f}"],
                    ["Outstanding balance", f"{currency} {summary['outstanding_balance']:.2f}"],
                ],
                colWidths=[60 * mm, 60 * mm],
            ),
            Spacer(1, 6 * mm),
        ]

        if not data["rows"]:
            story.append(Paragraph("No statement activity yet.", styles["Normal"]))
        else:
            rows = [["Date", "Type", "Reference", "Description", "Debit", "Credit", "Balance"]]
            for row in data["rows"]:
                rows.append([
                    row["date"].date().isoformat(),
                    row["type"].replace("_", " ").title(),
                    escape(row["reference"]),
                    escape(row["description"]),
                    f"{row['debit']:.2f}" if row["debit"] else "",
                    f"{row['credit']:.2f}" if row["credit"] else "",
                    f"{row['balance']:.2f}",
                ])
            table = Table(rows, repeatRows=1, colWidths=[22 * mm, 26 * mm, 26 * mm, 48 * mm, 20 * mm, 20 * mm, 22 * mm])
            table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2563EB")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E5E7EB")),
                ("ALIGN", (4, 1), (-1, -1), "RIGHT"),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
            ]))
            story.append(table)

        doc.build(story)
        safe_name = "".join(c if c.isalnum() else "-" for c in customer.name).strip("-") or "customer"
        filename = f"statement-{safe_name}-{data['generated_at'].date().isoformat()}.pdf"
        return filename, buffer.getvalue()
