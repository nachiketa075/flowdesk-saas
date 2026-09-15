import uuid
from datetime import date, timedelta
from decimal import Decimal
from html import escape
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session

from app.core.exceptions import BusinessRuleError, ConflictError, NotFoundError, ValidationAppError
from app.models.business import Business
from app.models.quotation import Quotation, QuotationItem, QuotationStatus
from app.models.user import User
from app.repositories.customer_repository import CustomerRepository
from app.repositories.product_repository import ProductRepository
from app.repositories.quotation_repository import QuotationRepository
from app.schemas.order import OrderCreateRequest, OrderItemCreateRequest
from app.schemas.quotation import QuotationCreateRequest, QuotationItemCreateRequest, QuotationUpdateRequest
from app.services.audit_service import AuditService
from app.services.order_service import OrderService

# A manual status action (POST .../status) never reaches CONVERTED -- that
# only happens through convert_to_order(), which needs its own eligibility
# check (must currently be ACCEPTED) rather than a generic transition.
ALLOWED_STATUS_TRANSITIONS: dict[QuotationStatus, set[QuotationStatus]] = {
    QuotationStatus.DRAFT: {QuotationStatus.SENT, QuotationStatus.REJECTED},
    QuotationStatus.SENT: {QuotationStatus.ACCEPTED, QuotationStatus.REJECTED, QuotationStatus.EXPIRED},
    QuotationStatus.ACCEPTED: {QuotationStatus.REJECTED, QuotationStatus.EXPIRED},
    QuotationStatus.REJECTED: set(),
    QuotationStatus.EXPIRED: set(),
    QuotationStatus.CONVERTED: set(),
}


class QuotationService:
    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id
        self.repo = QuotationRepository(db, business_id)
        self.customer_repo = CustomerRepository(db, business_id)
        self.product_repo = ProductRepository(db, business_id)
        self.audit = AuditService(db)

    def _build_items(self, items_data: list[QuotationItemCreateRequest]) -> tuple[list[QuotationItem], Decimal]:
        """Same arithmetic as OrderService._build_items -- a quotation is
        priced exactly like an order would be, so conversion never needs a
        second pricing engine or produces a different total."""
        items: list[QuotationItem] = []
        subtotal = Decimal(0)

        for item_data in items_data:
            product = self.product_repo.get(item_data.product_id)
            if product is None:
                raise ValidationAppError(f"Product {item_data.product_id} does not exist in this business")

            unit_price = item_data.unit_price if item_data.unit_price is not None else Decimal(str(product.selling_price))
            line_total = (unit_price * item_data.quantity) - item_data.discount + item_data.tax
            subtotal += unit_price * item_data.quantity

            items.append(
                QuotationItem(
                    product_id=product.id,
                    product_name=product.name,
                    sku=product.sku,
                    quantity=item_data.quantity,
                    unit_price=unit_price,
                    discount=item_data.discount,
                    tax=item_data.tax,
                    line_total=line_total,
                )
            )

        return items, subtotal

    def _compute_total(self, items: list[QuotationItem], subtotal: Decimal, header_discount: Decimal, header_tax: Decimal) -> Decimal:
        items_discount = sum((item.discount for item in items), Decimal(0))
        items_tax = sum((item.tax for item in items), Decimal(0))
        return subtotal - items_discount + items_tax - header_discount + header_tax

    def create_quotation(self, data: QuotationCreateRequest, actor: User) -> Quotation:
        customer = self.customer_repo.get(data.customer_id)
        if customer is None:
            raise ValidationAppError("customer_id does not refer to a customer in this business")
        business = self.db.get(Business, self.business_id)

        issue_date = data.issue_date or date.today()
        valid_until = data.valid_until or issue_date + timedelta(days=14)
        if valid_until < issue_date:
            raise ValidationAppError("valid_until must be on or after issue_date")

        items, subtotal = self._build_items(data.items)
        total = self._compute_total(items, subtotal, data.discount, data.tax)
        quotation_number = self.repo.next_quotation_number()

        quotation = Quotation(
            business_id=self.business_id,
            customer_id=customer.id,
            created_by=actor.id,
            quotation_number=quotation_number,
            currency=business.currency,
            status=QuotationStatus.DRAFT,
            issue_date=issue_date,
            valid_until=valid_until,
            subtotal=subtotal,
            discount=data.discount,
            tax=data.tax,
            total=total,
            notes=data.notes,
            items=items,
        )
        self.repo.add(quotation)

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="create_quotation",
            entity_type="quotation",
            entity_id=str(quotation.id),
            new_value={"quotation_number": quotation_number, "total": str(total)},
        )
        self.db.commit()
        return self.repo.get_with_items(quotation.id)

    def update_quotation(self, quotation_id: uuid.UUID, data: QuotationUpdateRequest, actor: User) -> Quotation:
        quotation = self.repo.get(quotation_id)
        if quotation is None:
            raise NotFoundError("Quotation not found")
        if quotation.status != QuotationStatus.DRAFT:
            raise ConflictError("Only draft quotations can be edited")

        if data.customer_id is not None:
            customer = self.customer_repo.get(data.customer_id)
            if customer is None:
                raise ValidationAppError("customer_id does not refer to a customer in this business")
            quotation.customer_id = customer.id

        if data.items is not None:
            for item in list(quotation.items):
                self.db.delete(item)
            self.db.flush()
            items, subtotal = self._build_items(data.items)
            for item in items:
                item.quotation_id = quotation.id
                self.db.add(item)
            quotation.subtotal = subtotal
            self.db.flush()
            self.db.refresh(quotation, attribute_names=["items"])
            quotation.total = self._compute_total(
                quotation.items, subtotal,
                data.discount if data.discount is not None else quotation.discount,
                data.tax if data.tax is not None else quotation.tax,
            )

        if data.discount is not None:
            quotation.discount = data.discount
        if data.tax is not None:
            quotation.tax = data.tax
        if data.items is None and (data.discount is not None or data.tax is not None):
            quotation.total = self._compute_total(quotation.items, quotation.subtotal, quotation.discount, quotation.tax)

        if data.issue_date is not None:
            quotation.issue_date = data.issue_date
        if data.valid_until is not None:
            quotation.valid_until = data.valid_until
        if quotation.valid_until < quotation.issue_date:
            raise ValidationAppError("valid_until must be on or after issue_date")

        if data.notes is not None:
            quotation.notes = data.notes

        self.db.flush()
        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="update_quotation",
            entity_type="quotation",
            entity_id=str(quotation.id),
        )
        self.db.commit()
        return self.repo.get_with_items(quotation.id)

    def update_status(self, quotation_id: uuid.UUID, new_status: QuotationStatus, actor: User) -> Quotation:
        quotation = self.repo.get_for_update(quotation_id)
        if quotation is None:
            raise NotFoundError("Quotation not found")

        allowed = ALLOWED_STATUS_TRANSITIONS.get(quotation.status, set())
        if new_status not in allowed:
            raise BusinessRuleError(
                f"Cannot move a quotation from {quotation.status.value} to {new_status.value}"
            )

        old_status = quotation.status
        quotation.status = new_status

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="change_quotation_status",
            entity_type="quotation",
            entity_id=str(quotation.id),
            old_value={"status": old_status.value},
            new_value={"status": new_status.value},
        )
        self.db.commit()
        return self.repo.get_with_items(quotation.id)

    def convert_to_order(self, quotation_id: uuid.UUID, actor: User):
        """Reuses OrderService.create_order() for the actual order creation --
        no second order-creation implementation -- with each item's exact
        quoted unit_price/discount/tax passed through explicitly so nothing
        is re-priced against current product prices.

        Double-conversion safety: the quotation row is locked, then flipped to
        CONVERTED *before* calling create_order(). create_order() commits, and
        because both changes share this same session, that one commit
        persists the new order and the CONVERTED status atomically. Any
        concurrent request blocked on the row lock will, upon acquiring it,
        see status=CONVERTED and be rejected -- the race window closes at the
        same instant the order becomes real, not after.
        """
        quotation = self.repo.get_for_update(quotation_id)
        if quotation is None:
            raise NotFoundError("Quotation not found")
        if quotation.status != QuotationStatus.ACCEPTED:
            raise BusinessRuleError(
                f"Only accepted quotations can be converted to an order (currently {quotation.status.value})"
            )
        if quotation.converted_order_id is not None:
            raise ConflictError("This quotation has already been converted to an order")
        if any(item.product_id is None for item in quotation.items):
            raise BusinessRuleError(
                "One or more products on this quotation no longer exist and must be removed before converting"
            )

        order_request = OrderCreateRequest(
            customer_id=quotation.customer_id,
            items=[
                OrderItemCreateRequest(
                    product_id=item.product_id, quantity=item.quantity,
                    unit_price=item.unit_price, discount=item.discount, tax=item.tax,
                )
                for item in quotation.items
            ],
            discount=quotation.discount,
            tax=quotation.tax,
            notes=quotation.notes,
        )

        # Flip to CONVERTED now, before calling create_order(): its internal
        # commit will persist this status change atomically together with the
        # new order (see docstring above).
        quotation.status = QuotationStatus.CONVERTED
        self.db.flush()

        order = OrderService(self.db, self.business_id).create_order(order_request, actor)

        quotation.converted_order_id = order.id
        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="convert_quotation_to_order",
            entity_type="quotation",
            entity_id=str(quotation.id),
            new_value={"order_id": str(order.id), "order_number": order.order_number},
        )
        self.db.commit()
        return order

    def get_quotation(self, quotation_id: uuid.UUID) -> Quotation:
        quotation = self.repo.get_with_items(quotation_id)
        if quotation is None:
            raise NotFoundError("Quotation not found")
        return quotation

    def render_pdf(self, quotation_id: uuid.UUID) -> tuple[str, bytes]:
        quotation = self.get_quotation(quotation_id)
        business = self.db.get(Business, self.business_id)
        currency = quotation.currency

        buffer = BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=16 * mm, leftMargin=16 * mm, topMargin=14 * mm, bottomMargin=14 * mm)
        styles = getSampleStyleSheet()
        story = [
            Paragraph(escape(business.legal_name or business.name), styles["Title"]),
            Paragraph(escape(", ".join(filter(None, [business.address, business.city, business.state, business.country, business.postal_code]))), styles["Normal"]),
            Spacer(1, 8 * mm),
            Table(
                [
                    [Paragraph("<b>QUOTATION</b>", styles["Heading1"]), ""],
                    ["Quotation number", quotation.quotation_number],
                    ["Status", quotation.status.value],
                    ["Issue date", quotation.issue_date.isoformat()],
                    ["Valid until", quotation.valid_until.isoformat()],
                ],
                colWidths=[55 * mm, 105 * mm],
            ),
            Spacer(1, 6 * mm),
            Paragraph("<b>Prepared For</b>", styles["Heading3"]),
            Paragraph(escape(quotation.customer.name), styles["Normal"]),
            Spacer(1, 6 * mm),
        ]

        if not quotation.items:
            story.append(Paragraph("No line items on this quotation.", styles["Normal"]))
        else:
            rows = [["Description", "Qty", "Unit price", "Discount", "Tax", "Amount"]]
            for item in quotation.items:
                rows.append([
                    escape(item.product_name),
                    str(item.quantity),
                    f"{currency} {item.unit_price:.2f}",
                    f"{item.discount:.2f}",
                    f"{item.tax:.2f}",
                    f"{item.line_total:.2f}",
                ])
            item_table = Table(rows, repeatRows=1, colWidths=[60 * mm, 15 * mm, 30 * mm, 22 * mm, 20 * mm, 28 * mm])
            item_table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2563EB")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E5E7EB")),
                ("ALIGN", (1, 1), (-1, -1), "RIGHT"),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
            ]))
            story.extend([item_table, Spacer(1, 6 * mm)])

        totals = Table([
            ["Subtotal", f"{currency} {quotation.subtotal:.2f}"],
            ["Discount", f"{currency} {quotation.discount:.2f}"],
            ["Tax", f"{currency} {quotation.tax:.2f}"],
            ["Total", f"{currency} {quotation.total:.2f}"],
        ], colWidths=[35 * mm, 40 * mm], hAlign="RIGHT")
        totals.setStyle(TableStyle([("ALIGN", (1, 0), (1, -1), "RIGHT"), ("LINEABOVE", (0, 3), (-1, 3), 1, colors.black), ("FONTNAME", (0, 3), (-1, 3), "Helvetica-Bold")]))
        story.append(totals)
        if quotation.notes:
            story.extend([Spacer(1, 7 * mm), Paragraph("<b>Notes</b>", styles["Heading3"]), Paragraph(escape(quotation.notes), styles["BodyText"])])

        doc.build(story)
        safe_number = "".join(c if c.isalnum() or c == "-" else "-" for c in quotation.quotation_number)
        return f"{safe_number}.pdf", buffer.getvalue()
