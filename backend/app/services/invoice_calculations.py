from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP

from app.core.exceptions import ValidationAppError


MONEY = Decimal("0.01")


def money(value: Decimal | int | str) -> Decimal:
    return Decimal(value).quantize(MONEY, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class InvoiceTotals:
    subtotal: Decimal
    discount: Decimal
    tax: Decimal
    total: Decimal


def calculate_line(*, quantity: int, unit_price: Decimal, discount: Decimal, tax: Decimal) -> Decimal:
    gross = money(unit_price) * quantity
    discount = money(discount)
    tax = money(tax)
    if discount > gross:
        raise ValidationAppError("Line discount cannot exceed the line's gross amount")
    return money(gross - discount + tax)


def calculate_invoice_totals(
    lines: list[tuple[int, Decimal, Decimal, Decimal]],
    *,
    invoice_discount: Decimal = Decimal("0.00"),
    invoice_tax: Decimal = Decimal("0.00"),
) -> InvoiceTotals:
    subtotal = money(sum((money(price) * quantity for quantity, price, _, _ in lines), Decimal("0.00")))
    line_discount = money(sum((money(discount) for _, _, discount, _ in lines), Decimal("0.00")))
    line_tax = money(sum((money(tax) for _, _, _, tax in lines), Decimal("0.00")))
    discount = money(line_discount + money(invoice_discount))
    tax = money(line_tax + money(invoice_tax))
    if discount > subtotal:
        raise ValidationAppError("Invoice discount cannot exceed subtotal")
    return InvoiceTotals(subtotal=subtotal, discount=discount, tax=tax, total=money(subtotal - discount + tax))
