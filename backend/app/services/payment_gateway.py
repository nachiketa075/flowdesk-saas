"""Payment gateway abstraction. `ManualEntryGateway` is the only implementation
today -- it just records that staff manually collected payment (cash, bank
transfer, etc). Plugging in Stripe/Razorpay later means adding a class here
that implements the same Protocol; PaymentService and callers don't change.
"""

from dataclasses import dataclass
from decimal import Decimal
from typing import Protocol

from app.models.payment import PaymentMethod, PaymentRecordStatus


@dataclass
class ChargeResult:
    status: PaymentRecordStatus
    provider_reference: str | None = None


class PaymentGateway(Protocol):
    def charge(self, *, amount: Decimal, method: PaymentMethod, reference_number: str | None) -> ChargeResult: ...


class ManualEntryGateway:
    """No network call: whatever status the staff member records is authoritative,
    since the money already changed hands outside the system (cash handed over,
    bank transfer confirmed by other means, etc)."""

    def charge(self, *, amount: Decimal, method: PaymentMethod, reference_number: str | None) -> ChargeResult:
        return ChargeResult(status=PaymentRecordStatus.COMPLETED, provider_reference=reference_number)


def get_payment_gateway() -> PaymentGateway:
    return ManualEntryGateway()
