import uuid

from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.models.business import Business
from app.models.user import User
from app.schemas.business import BusinessSettingsUpdateRequest
from app.services.audit_service import AuditService


class BusinessSettingsService:
    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id
        self.audit = AuditService(db)

    def get(self) -> Business:
        business = self.db.get(Business, self.business_id)
        if business is None:
            raise NotFoundError("Business not found")
        return business

    def update(self, data: BusinessSettingsUpdateRequest, actor: User) -> Business:
        business = self.get()

        updates = data.model_dump(exclude_unset=True)
        if updates:
            old_value = {field: getattr(business, field) for field in updates}
            for field, value in updates.items():
                setattr(business, field, value)
            self.db.flush()

            self.audit.log(
                business_id=self.business_id,
                user_id=actor.id,
                user_email=actor.email,
                action="update_business_settings",
                entity_type="business",
                entity_id=str(self.business_id),
                old_value=old_value,
                new_value=updates,
            )
        self.db.commit()
        return business
