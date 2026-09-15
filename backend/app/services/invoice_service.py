import logging
import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from html import escape
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.exceptions import (
    BusinessRuleError,
    ConflictError,
    MailDeliveryError,
    NotFoundError,
    ValidationAppError,
)
from app.models.business import Business
from app.models.invoice import Invoice, InvoiceItem, InvoiceStatus
from app.models.order import OrderStatus
from app.models.payment import Payment, PaymentRecordStatus
from app.models.user import User
from app.repositories.invoice_repository import InvoiceRepository
from app.repositories.order_repository import OrderRepository
from app.repositories.product_repository import ProductRepository
from app.schemas.invoice import InvoiceCreateRequest, InvoiceItemUpdateRequest, InvoiceUpdateRequest
from app.services.audit_service import AuditService
from app.services.invoice_calculations import calculate_invoice_totals, calculate_line, money
from app.services.mail_service import get_mail_service

logger = logging.getLogger("businessos.invoices")

# Statuses from which an invoice can be emailed to the customer -- the same
# set the app otherwise treats as "a real, finalized invoice" (DRAFT hasn't
# been committed to yet, CANCELLED shouldn't be sent to anyone).
SENDABLE_STATUSES = {
    InvoiceStatus.ISSUED,
    InvoiceStatus.PARTIALLY_PAID,
    InvoiceStatus.PAID,
    InvoiceStatus.OVERDUE,
}


class InvoiceService:
    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id
        self.repo = InvoiceRepository(db, business_id)
        self.order_repo = OrderRepository(db, business_id)
        self.product_repo = ProductRepository(db, business_id)
        self.audit = AuditService(db)

    @staticmethod
    def _status_for_balance(invoice: Invoice) -> InvoiceStatus:
        if invoice.balance_due <= 0:
            return InvoiceStatus.PAID
        if invoice.due_date < date.today():
            return InvoiceStatus.OVERDUE
        if invoice.amount_paid > 0:
            return InvoiceStatus.PARTIALLY_PAID
        return InvoiceStatus.ISSUED

    def create_from_order(self, data: InvoiceCreateRequest, actor: User) -> Invoice:
        order = self.order_repo.get_for_update(data.order_id)
        if order is None:
            raise NotFoundError("Order not found")
        if order.status in {OrderStatus.CANCELLED, OrderStatus.REFUNDED}:
            raise BusinessRuleError("Cancelled or refunded orders cannot be invoiced")
        if self.repo.get_by_order(order.id) is not None:
            raise ConflictError("An invoice already exists for this order")

        business = self.db.get(Business, self.business_id)
        if business is None:
            raise NotFoundError("Business not found")

        invoice_date = data.invoice_date or date.today()
        due_date = data.due_date or invoice_date + timedelta(days=30)
        if due_date < invoice_date:
            raise ValidationAppError("due_date must be on or after invoice_date")

        lines = [
            (
                item.quantity,
                Decimal(item.unit_price),
                Decimal(item.discount),
                Decimal(item.tax),
            )
            for item in order.items
        ]
        totals = calculate_invoice_totals(
            lines,
            invoice_discount=Decimal(order.discount),
            invoice_tax=Decimal(order.tax),
        )
        amount_paid = money(
            self.db.execute(
                select(func.coalesce(func.sum(Payment.amount), 0)).where(
                    Payment.business_id == self.business_id,
                    Payment.order_id == order.id,
                    Payment.status == PaymentRecordStatus.COMPLETED,
                )
            ).scalar_one()
        )

        invoice = Invoice(
            business_id=self.business_id,
            customer_id=order.customer_id,
            order_id=order.id,
            created_by=actor.id,
            invoice_number=self.repo.next_invoice_number(),
            status=InvoiceStatus.DRAFT,
            invoice_date=invoice_date,
            due_date=due_date,
            currency=business.currency,
            subtotal=totals.subtotal,
            discount=totals.discount,
            tax=totals.tax,
            total=totals.total,
            amount_paid=amount_paid,
            balance_due=money(max(totals.total - amount_paid, Decimal("0.00"))),
            customer_name=order.customer.name,
            customer_email=order.customer.email,
            customer_phone=order.customer.phone,
            customer_company=order.customer.company,
            customer_address=order.customer.address,
            customer_city=order.customer.city,
            customer_state=order.customer.state,
            customer_country=order.customer.country,
            business_name=business.name,
            business_legal_name=business.legal_name,
            business_email=business.email,
            business_phone=business.phone,
            business_address=business.address,
            business_city=business.city,
            business_state=business.state,
            business_country=business.country,
            business_tax_id=business.tax_id,
            notes=data.notes if data.notes is not None else order.notes,
            items=[
                InvoiceItem(
                    product_id=item.product_id,
                    item_name=item.product.name,
                    description=item.product.description,
                    quantity=item.quantity,
                    unit_price=money(Decimal(item.unit_price)),
                    discount=money(Decimal(item.discount)),
                    tax=money(Decimal(item.tax)),
                    line_total=calculate_line(
                        quantity=item.quantity,
                        unit_price=Decimal(item.unit_price),
                        discount=Decimal(item.discount),
                        tax=Decimal(item.tax),
                    ),
                )
                for item in order.items
            ],
        )
        self.repo.add(invoice)
        self.db.execute(
            update(Payment)
            .where(Payment.business_id == self.business_id, Payment.order_id == order.id)
            .values(invoice_id=invoice.id)
        )
        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="create_invoice",
            entity_type="invoice",
            entity_id=str(invoice.id),
            new_value={"invoice_number": invoice.invoice_number, "order_id": str(order.id), "total": str(invoice.total)},
        )
        self.db.commit()
        return self.get_invoice(invoice.id)

    def get_invoice(self, invoice_id: uuid.UUID) -> Invoice:
        invoice = self.repo.get_with_details(invoice_id)
        if invoice is None:
            raise NotFoundError("Invoice not found")
        return invoice

    def update_invoice(self, invoice_id: uuid.UUID, data: InvoiceUpdateRequest, actor: User) -> Invoice:
        invoice = self.repo.get_for_update(invoice_id)
        if invoice is None:
            raise NotFoundError("Invoice not found")
        if invoice.status != InvoiceStatus.DRAFT:
            raise ConflictError("Only draft invoices can be edited")

        invoice_date = data.invoice_date or invoice.invoice_date
        due_date = data.due_date or invoice.due_date
        if due_date < invoice_date:
            raise ValidationAppError("due_date must be on or after invoice_date")
        invoice.invoice_date = invoice_date
        invoice.due_date = due_date
        if "notes" in data.model_fields_set:
            invoice.notes = data.notes

        if data.items is not None:
            header_discount = money(Decimal(invoice.discount) - sum((Decimal(i.discount) for i in invoice.items), Decimal(0)))
            header_tax = money(Decimal(invoice.tax) - sum((Decimal(i.tax) for i in invoice.items), Decimal(0)))
            new_items = [self._build_updated_item(item) for item in data.items]
            totals = calculate_invoice_totals(
                [(i.quantity, i.unit_price, i.discount, i.tax) for i in new_items],
                invoice_discount=max(header_discount, Decimal(0)),
                invoice_tax=max(header_tax, Decimal(0)),
            )
            for item in list(invoice.items):
                self.db.delete(item)
            self.db.flush()
            invoice.items = new_items
            invoice.subtotal = totals.subtotal
            invoice.discount = totals.discount
            invoice.tax = totals.tax
            invoice.total = totals.total
            invoice.balance_due = money(max(totals.total - Decimal(invoice.amount_paid), Decimal("0.00")))

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="update_invoice",
            entity_type="invoice",
            entity_id=str(invoice.id),
        )
        self.db.commit()
        return self.get_invoice(invoice.id)

    def _build_updated_item(self, data: InvoiceItemUpdateRequest) -> InvoiceItem:
        if data.product_id is not None and self.product_repo.get(data.product_id) is None:
            raise ValidationAppError("product_id does not refer to a product in this business")
        return InvoiceItem(
            product_id=data.product_id,
            item_name=data.item_name,
            description=data.description,
            quantity=data.quantity,
            unit_price=money(data.unit_price),
            discount=money(data.discount),
            tax=money(data.tax),
            line_total=calculate_line(
                quantity=data.quantity,
                unit_price=data.unit_price,
                discount=data.discount,
                tax=data.tax,
            ),
        )

    def issue_invoice(self, invoice_id: uuid.UUID, actor: User) -> Invoice:
        invoice = self.repo.get_for_update(invoice_id)
        if invoice is None:
            raise NotFoundError("Invoice not found")
        if invoice.status != InvoiceStatus.DRAFT:
            raise ConflictError("Only draft invoices can be issued")
        invoice.status = self._status_for_balance(invoice)
        invoice.issued_at = datetime.now(timezone.utc)
        self._audit_status(invoice, actor, InvoiceStatus.DRAFT)
        self.db.commit()
        return self.get_invoice(invoice.id)

    def cancel_invoice(self, invoice_id: uuid.UUID, actor: User) -> Invoice:
        invoice = self.repo.get_for_update(invoice_id)
        if invoice is None:
            raise NotFoundError("Invoice not found")
        if invoice.status in {InvoiceStatus.PAID, InvoiceStatus.CANCELLED}:
            raise BusinessRuleError(f"A {invoice.status.value} invoice cannot be cancelled")
        if Decimal(invoice.amount_paid) > 0:
            raise BusinessRuleError("An invoice with completed payments cannot be cancelled")
        old_status = invoice.status
        invoice.status = InvoiceStatus.CANCELLED
        invoice.cancelled_at = datetime.now(timezone.utc)
        self._audit_status(invoice, actor, old_status)
        self.db.commit()
        return self.get_invoice(invoice.id)

    def _audit_status(self, invoice: Invoice, actor: User, old_status: InvoiceStatus) -> None:
        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="update_invoice_status",
            entity_type="invoice",
            entity_id=str(invoice.id),
            old_value={"status": old_status.value},
            new_value={"status": invoice.status.value},
        )

    def reconcile_for_order(self, order_id: uuid.UUID) -> None:
        invoice = (
            self.db.query(Invoice)
            .filter(Invoice.business_id == self.business_id, Invoice.order_id == order_id)
            .with_for_update()
            .one_or_none()
        )
        if invoice is None:
            return
        if invoice.status == InvoiceStatus.CANCELLED:
            return
        amount_paid = money(
            self.db.execute(
                select(func.coalesce(func.sum(Payment.amount), 0)).where(
                    Payment.business_id == self.business_id,
                    Payment.order_id == order_id,
                    Payment.status == PaymentRecordStatus.COMPLETED,
                )
            ).scalar_one()
        )
        invoice.amount_paid = amount_paid
        invoice.balance_due = money(max(Decimal(invoice.total) - amount_paid, Decimal("0.00")))
        if invoice.status != InvoiceStatus.DRAFT:
            invoice.status = self._status_for_balance(invoice)
        self.db.flush()

    def render_pdf(self, invoice_id: uuid.UUID) -> tuple[str, bytes]:
        invoice = self.get_invoice(invoice_id)
        buffer = BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=16 * mm, leftMargin=16 * mm, topMargin=14 * mm, bottomMargin=14 * mm)
        styles = getSampleStyleSheet()
        story = [
            Paragraph(escape(invoice.business_legal_name or invoice.business_name), styles["Title"]),
            Paragraph(escape(", ".join(filter(None, [invoice.business_address, invoice.business_city, invoice.business_state, invoice.business_country]))), styles["Normal"]),
            Spacer(1, 8 * mm),
            Table(
                [
                    [Paragraph("<b>INVOICE</b>", styles["Heading1"]), ""],
                    ["Invoice number", invoice.invoice_number],
                    ["Status", invoice.status.value],
                    ["Invoice date", invoice.invoice_date.isoformat()],
                    ["Due date", invoice.due_date.isoformat()],
                    ["Related order", invoice.order.order_number],
                ],
                colWidths=[55 * mm, 105 * mm],
            ),
            Spacer(1, 6 * mm),
            Paragraph("<b>Bill To</b>", styles["Heading3"]),
            Paragraph(escape(invoice.customer_name), styles["Normal"]),
            Paragraph(escape(", ".join(filter(None, [invoice.customer_company, invoice.customer_address, invoice.customer_city, invoice.customer_state, invoice.customer_country]))), styles["Normal"]),
            Spacer(1, 6 * mm),
        ]
        rows = [["Description", "Qty", "Unit price", "Discount", "Tax", "Amount"]]
        for item in invoice.items:
            description = escape(item.item_name)
            if item.description:
                description += f"<br/><font size='7' color='#6B7280'>{escape(item.description)}</font>"
            rows.append([
                Paragraph(description, styles["BodyText"]),
                str(item.quantity),
                f"{invoice.currency} {item.unit_price:.2f}",
                f"{item.discount:.2f}",
                f"{item.tax:.2f}",
                f"{item.line_total:.2f}",
            ])
        item_table = Table(rows, repeatRows=1, colWidths=[55 * mm, 13 * mm, 28 * mm, 22 * mm, 20 * mm, 27 * mm])
        item_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2563EB")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E5E7EB")),
            ("ALIGN", (1, 1), (-1, -1), "RIGHT"),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, 0), 7),
            ("TOPPADDING", (0, 0), (-1, 0), 7),
        ]))
        story.extend([item_table, Spacer(1, 6 * mm)])
        totals = Table([
            ["Subtotal", f"{invoice.currency} {invoice.subtotal:.2f}"],
            ["Discount", f"{invoice.currency} {invoice.discount:.2f}"],
            ["Tax", f"{invoice.currency} {invoice.tax:.2f}"],
            ["Total", f"{invoice.currency} {invoice.total:.2f}"],
            ["Paid", f"{invoice.currency} {invoice.amount_paid:.2f}"],
            ["Balance due", f"{invoice.currency} {invoice.balance_due:.2f}"],
        ], colWidths=[35 * mm, 40 * mm], hAlign="RIGHT")
        totals.setStyle(TableStyle([("ALIGN", (1, 0), (1, -1), "RIGHT"), ("LINEABOVE", (0, 3), (-1, 3), 1, colors.black), ("FONTNAME", (0, 3), (-1, 3), "Helvetica-Bold")]))
        story.append(totals)
        if invoice.notes:
            story.extend([Spacer(1, 7 * mm), Paragraph("<b>Notes</b>", styles["Heading3"]), Paragraph(escape(invoice.notes), styles["BodyText"])])
        doc.build(story)
        return f"{invoice.invoice_number}.pdf", buffer.getvalue()

    def send_invoice_email(self, invoice_id: uuid.UUID, actor: User) -> Invoice:
        """Emails the same PDF a user could download manually to the invoice's
        recipient. Uses the customer_email snapshotted onto the invoice at
        creation time (like every other customer_* field on Invoice), not the
        customer's current email -- an invoice is a historical document, and
        should keep going to the address it was actually billed to even if the
        customer record changes later.

        Nothing is written to the database unless the mail provider reports
        success: the audit log call sits after get_mail_service().send(), so a
        provider failure propagates before any "it was sent" record exists.
        """
        invoice = self.get_invoice(invoice_id)
        if invoice.status not in SENDABLE_STATUSES:
            raise ConflictError(
                f"Only issued invoices can be emailed (currently {invoice.status.value})"
            )

        recipient = invoice.customer_email
        if not recipient:
            raise BusinessRuleError("Customer does not have an email address")

        business_name = invoice.business_legal_name or invoice.business_name
        subject = f"Invoice {invoice.invoice_number} from {business_name}"
        body = (
            f"Hello {invoice.customer_name},\n\n"
            f"Please find attached invoice {invoice.invoice_number}.\n\n"
            f"Total: {invoice.currency} {invoice.total:.2f}\n"
            f"Due date: {invoice.due_date.isoformat()}\n\n"
            f"Regards,\n{business_name}"
        )

        _, pdf_bytes = self.render_pdf(invoice_id)
        safe_number = "".join(c if c.isalnum() or c == "-" else "-" for c in invoice.invoice_number)
        filename = f"invoice-{safe_number}.pdf"

        try:
            get_mail_service().send(
                to=recipient,
                subject=subject,
                body=body,
                attachment_filename=filename,
                attachment_content=pdf_bytes,
                attachment_content_type="application/pdf",
            )
        except Exception:
            logger.exception("Failed to send invoice email for invoice %s", invoice.id)
            raise MailDeliveryError("Could not send the invoice email. Please try again.") from None

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="send_invoice_email",
            entity_type="invoice",
            entity_id=str(invoice.id),
            new_value={"recipient": recipient, "invoice_number": invoice.invoice_number},
        )
        self.db.commit()
        return invoice
