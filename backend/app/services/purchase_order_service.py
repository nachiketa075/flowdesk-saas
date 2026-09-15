import uuid
from datetime import date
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

from app.core.exceptions import BusinessRuleError, ConflictError, NotFoundError, ValidationAppError
from app.models.business import Business
from app.models.inventory_transaction import InventoryTransactionType
from app.models.purchase_order import PurchaseOrder, PurchaseOrderItem, PurchaseOrderStatus
from app.models.user import User
from app.repositories.product_repository import ProductRepository
from app.repositories.purchase_order_repository import PurchaseOrderRepository
from app.repositories.supplier_repository import SupplierRepository
from app.schemas.purchase_order import (
    PurchaseOrderCreateRequest,
    PurchaseOrderItemCreateRequest,
    PurchaseOrderUpdateRequest,
    ReceiveGoodsRequest,
)
from app.services.audit_service import AuditService
from app.services.inventory_service import InventoryService

# Mark-as-ordered and cancel are explicit actions with their own eligibility
# rules (see mark_ordered/cancel below) rather than a generic status-update
# endpoint -- PARTIALLY_RECEIVED/RECEIVED are only ever reached automatically
# through receive_goods(), never as a directly-requested transition, so there
# is no arbitrary-status-change surface at all for this resource.


class PurchaseOrderService:
    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id
        self.repo = PurchaseOrderRepository(db, business_id)
        self.supplier_repo = SupplierRepository(db, business_id)
        self.product_repo = ProductRepository(db, business_id)
        self.inventory = InventoryService(db, business_id)
        self.audit = AuditService(db)

    def _build_items(
        self, items_data: list[PurchaseOrderItemCreateRequest]
    ) -> tuple[list[PurchaseOrderItem], Decimal]:
        items: list[PurchaseOrderItem] = []
        subtotal = Decimal(0)

        for item_data in items_data:
            product = self.product_repo.get(item_data.product_id)
            if product is None:
                raise ValidationAppError(f"Product {item_data.product_id} does not exist in this business")

            unit_cost = item_data.unit_cost if item_data.unit_cost is not None else Decimal(str(product.cost_price))
            line_total = unit_cost * item_data.quantity_ordered
            subtotal += line_total

            items.append(
                PurchaseOrderItem(
                    product_id=product.id,
                    product_name=product.name,
                    sku=product.sku,
                    quantity_ordered=item_data.quantity_ordered,
                    quantity_received=0,
                    unit_cost=unit_cost,
                    line_total=line_total,
                )
            )

        return items, subtotal

    def _compute_total(self, subtotal: Decimal, discount: Decimal, tax: Decimal) -> Decimal:
        return subtotal - discount + tax

    def create_purchase_order(self, data: PurchaseOrderCreateRequest, actor: User) -> PurchaseOrder:
        supplier = self.supplier_repo.get(data.supplier_id)
        if supplier is None:
            raise ValidationAppError("supplier_id does not refer to a supplier in this business")

        business = self.db.get(Business, self.business_id)
        order_date = data.order_date or date.today()
        if data.expected_delivery_date and data.expected_delivery_date < order_date:
            raise ValidationAppError("expected_delivery_date must be on or after order_date")

        items, subtotal = self._build_items(data.items)
        total = self._compute_total(subtotal, data.discount, data.tax)
        po_number = self.repo.next_purchase_order_number()

        purchase_order = PurchaseOrder(
            business_id=self.business_id,
            supplier_id=supplier.id,
            created_by=actor.id,
            purchase_order_number=po_number,
            currency=business.currency,
            status=PurchaseOrderStatus.DRAFT,
            order_date=order_date,
            expected_delivery_date=data.expected_delivery_date,
            subtotal=subtotal,
            discount=data.discount,
            tax=data.tax,
            total=total,
            notes=data.notes,
            items=items,
        )
        self.repo.add(purchase_order)

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="create_purchase_order",
            entity_type="purchase_order",
            entity_id=str(purchase_order.id),
            new_value={"purchase_order_number": po_number, "total": str(total)},
        )
        self.db.commit()
        return self.repo.get_with_items(purchase_order.id)

    def update_purchase_order(
        self, purchase_order_id: uuid.UUID, data: PurchaseOrderUpdateRequest, actor: User
    ) -> PurchaseOrder:
        po = self.repo.get(purchase_order_id)
        if po is None:
            raise NotFoundError("Purchase order not found")
        if po.status != PurchaseOrderStatus.DRAFT:
            raise ConflictError("Only draft purchase orders can be edited")

        if data.supplier_id is not None:
            supplier = self.supplier_repo.get(data.supplier_id)
            if supplier is None:
                raise ValidationAppError("supplier_id does not refer to a supplier in this business")
            po.supplier_id = supplier.id

        if data.items is not None:
            for item in list(po.items):
                self.db.delete(item)
            self.db.flush()
            items, subtotal = self._build_items(data.items)
            for item in items:
                item.purchase_order_id = po.id
                self.db.add(item)
            po.subtotal = subtotal
            self.db.flush()
            self.db.refresh(po, attribute_names=["items"])
            po.total = self._compute_total(
                subtotal,
                data.discount if data.discount is not None else po.discount,
                data.tax if data.tax is not None else po.tax,
            )

        if data.discount is not None:
            po.discount = data.discount
        if data.tax is not None:
            po.tax = data.tax
        if data.items is None and (data.discount is not None or data.tax is not None):
            po.total = self._compute_total(po.subtotal, po.discount, po.tax)

        if data.order_date is not None:
            po.order_date = data.order_date
        if data.expected_delivery_date is not None:
            po.expected_delivery_date = data.expected_delivery_date
        if po.expected_delivery_date and po.expected_delivery_date < po.order_date:
            raise ValidationAppError("expected_delivery_date must be on or after order_date")

        if data.notes is not None:
            po.notes = data.notes

        self.db.flush()
        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="update_purchase_order",
            entity_type="purchase_order",
            entity_id=str(po.id),
        )
        self.db.commit()
        return self.repo.get_with_items(po.id)

    def mark_ordered(self, purchase_order_id: uuid.UUID, actor: User) -> PurchaseOrder:
        po = self.repo.get_for_update(purchase_order_id)
        if po is None:
            raise NotFoundError("Purchase order not found")
        if po.status != PurchaseOrderStatus.DRAFT:
            raise ConflictError(f"Only draft purchase orders can be marked as ordered (currently {po.status.value})")

        po.status = PurchaseOrderStatus.ORDERED

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="order_purchase_order",
            entity_type="purchase_order",
            entity_id=str(po.id),
        )
        self.db.commit()
        return self.repo.get_with_items(po.id)

    def receive_goods(self, purchase_order_id: uuid.UUID, data: ReceiveGoodsRequest, actor: User) -> PurchaseOrder:
        """Locks the PO and every referenced product, validates every requested
        line BEFORE mutating anything, then applies all receipts (stock +
        quantity_received + PO status) inside one DB transaction -- a failure
        partway through rolls everything back rather than leaving some items
        received and others not, and the PO row lock serializes concurrent
        receive calls so two requests can never together over-receive a line.
        """
        po = self.repo.get_for_update(purchase_order_id)
        if po is None:
            raise NotFoundError("Purchase order not found")
        if po.status not in (PurchaseOrderStatus.ORDERED, PurchaseOrderStatus.PARTIALLY_RECEIVED):
            raise ConflictError(
                f"Purchase order must be ORDERED or PARTIALLY_RECEIVED to receive goods (currently {po.status.value})"
            )

        items = self.db.execute(
            select(PurchaseOrderItem).where(PurchaseOrderItem.purchase_order_id == po.id)
        ).scalars().all()
        items_by_id = {item.id: item for item in items}

        requested_item_ids = [line.item_id for line in data.items]
        if len(requested_item_ids) != len(set(requested_item_ids)):
            raise ValidationAppError("Each purchase order item may only appear once per receive request")

        # Pass 1: validate every line fully before touching any state.
        for line in data.items:
            item = items_by_id.get(line.item_id)
            if item is None:
                raise ValidationAppError(f"Item {line.item_id} does not belong to this purchase order")
            remaining = item.quantity_ordered - item.quantity_received
            if line.quantity > remaining:
                raise BusinessRuleError(
                    f"Cannot receive {line.quantity} of {item.product_name}: only {remaining} remaining "
                    f"(ordered {item.quantity_ordered}, already received {item.quantity_received})"
                )
            if item.product_id is None:
                raise BusinessRuleError(
                    f"{item.product_name} no longer exists as a product and cannot be received"
                )

        # Pass 2: apply. Products are locked individually (not all up front) to
        # match the existing OrderService.confirm_order locking order.
        for line in data.items:
            item = items_by_id[line.item_id]
            product = self.product_repo.get_for_update(item.product_id)
            if product is None:
                raise BusinessRuleError(
                    f"{item.product_name} no longer exists as a product and cannot be received"
                )

            self.inventory.apply_transaction(
                product=product,
                type=InventoryTransactionType.RECEIVED,
                quantity_delta=line.quantity,
                reference_type="purchase_order",
                reference_id=str(po.id),
                actor_id=actor.id,
            )
            item.quantity_received += line.quantity

        self.db.flush()
        if all(item.quantity_received >= item.quantity_ordered for item in items):
            po.status = PurchaseOrderStatus.RECEIVED
        else:
            po.status = PurchaseOrderStatus.PARTIALLY_RECEIVED

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="receive_purchase_order",
            entity_type="purchase_order",
            entity_id=str(po.id),
            new_value={
                "received": [{"item_id": str(line.item_id), "quantity": line.quantity} for line in data.items],
                "status": po.status.value,
            },
        )
        self.db.commit()
        return self.repo.get_with_items(po.id)

    def cancel(self, purchase_order_id: uuid.UUID, actor: User) -> PurchaseOrder:
        po = self.repo.get_for_update(purchase_order_id)
        if po is None:
            raise NotFoundError("Purchase order not found")

        if po.status not in (PurchaseOrderStatus.DRAFT, PurchaseOrderStatus.ORDERED):
            # PARTIALLY_RECEIVED/RECEIVED already rejected here: receive_goods()
            # always advances status away from ORDERED the moment anything is
            # received, so "ORDERED with a receipt already recorded" should never
            # occur -- but the explicit check below is kept as a second line of
            # defense in case that invariant is ever weakened.
            raise ConflictError(
                f"Only draft or ordered purchase orders can be cancelled (currently {po.status.value})"
            )
        if po.status == PurchaseOrderStatus.ORDERED:
            items = self.db.execute(
                select(PurchaseOrderItem).where(PurchaseOrderItem.purchase_order_id == po.id)
            ).scalars().all()
            if any(item.quantity_received > 0 for item in items):
                raise BusinessRuleError("Cannot cancel a purchase order that has already received goods")

        po.status = PurchaseOrderStatus.CANCELLED

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="cancel_purchase_order",
            entity_type="purchase_order",
            entity_id=str(po.id),
        )
        self.db.commit()
        return self.repo.get_with_items(po.id)

    def get_purchase_order(self, purchase_order_id: uuid.UUID) -> PurchaseOrder:
        po = self.repo.get_with_items(purchase_order_id)
        if po is None:
            raise NotFoundError("Purchase order not found")
        return po

    def render_pdf(self, purchase_order_id: uuid.UUID) -> tuple[str, bytes]:
        po = self.get_purchase_order(purchase_order_id)
        business = self.db.get(Business, self.business_id)
        currency = po.currency

        buffer = BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=16 * mm, leftMargin=16 * mm, topMargin=14 * mm, bottomMargin=14 * mm)
        styles = getSampleStyleSheet()
        story = [
            Paragraph(escape(business.legal_name or business.name), styles["Title"]),
            Paragraph(escape(", ".join(filter(None, [business.address, business.city, business.state, business.country, business.postal_code]))), styles["Normal"]),
            Spacer(1, 8 * mm),
            Table(
                [
                    [Paragraph("<b>PURCHASE ORDER</b>", styles["Heading1"]), ""],
                    ["PO number", po.purchase_order_number],
                    ["Status", po.status.value],
                    ["Order date", po.order_date.isoformat()],
                    ["Expected delivery", po.expected_delivery_date.isoformat() if po.expected_delivery_date else "—"],
                ],
                colWidths=[55 * mm, 105 * mm],
            ),
            Spacer(1, 6 * mm),
            Paragraph("<b>Supplier</b>", styles["Heading3"]),
            Paragraph(escape(po.supplier.name), styles["Normal"]),
            Spacer(1, 6 * mm),
        ]

        if not po.items:
            story.append(Paragraph("No line items on this purchase order.", styles["Normal"]))
        else:
            rows = [["Description", "Ordered", "Received", "Unit cost", "Amount"]]
            for item in po.items:
                rows.append([
                    escape(item.product_name),
                    str(item.quantity_ordered),
                    str(item.quantity_received),
                    f"{currency} {item.unit_cost:.2f}",
                    f"{item.line_total:.2f}",
                ])
            item_table = Table(rows, repeatRows=1, colWidths=[65 * mm, 25 * mm, 25 * mm, 30 * mm, 30 * mm])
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
            ["Subtotal", f"{currency} {po.subtotal:.2f}"],
            ["Discount", f"{currency} {po.discount:.2f}"],
            ["Tax", f"{currency} {po.tax:.2f}"],
            ["Total", f"{currency} {po.total:.2f}"],
        ], colWidths=[35 * mm, 40 * mm], hAlign="RIGHT")
        totals.setStyle(TableStyle([("ALIGN", (1, 0), (1, -1), "RIGHT"), ("LINEABOVE", (0, 3), (-1, 3), 1, colors.black), ("FONTNAME", (0, 3), (-1, 3), "Helvetica-Bold")]))
        story.append(totals)
        if po.notes:
            story.extend([Spacer(1, 7 * mm), Paragraph("<b>Notes</b>", styles["Heading3"]), Paragraph(escape(po.notes), styles["BodyText"])])

        doc.build(story)
        safe_number = "".join(c if c.isalnum() or c == "-" else "-" for c in po.purchase_order_number)
        return f"{safe_number}.pdf", buffer.getvalue()
