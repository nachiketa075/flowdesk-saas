from datetime import datetime, timezone

from app.models.business import Business
from app.models.expense import Expense
from app.repositories.base import TenantScopedRepository


class ExpenseRepository(TenantScopedRepository[Expense]):
    model = Expense
    search_fields = ("description", "reference_number")

    def next_expense_number(self) -> str:
        """Same row-locked sequence pattern as OrderRepository.next_order_number
        / QuotationRepository.next_quotation_number."""
        business = (
            self.db.query(Business)
            .filter(Business.id == self.business_id)
            .populate_existing()
            .with_for_update()
            .one()
        )
        seq = business.next_expense_seq
        business.next_expense_seq = seq + 1
        self.db.flush()
        year = datetime.now(timezone.utc).year
        return f"EXP-{year}-{seq:06d}"
