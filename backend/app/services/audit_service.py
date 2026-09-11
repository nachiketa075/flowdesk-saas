import uuid

from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog


class AuditService:
    """Called from services at the point of mutation -- never from routers
    directly -- so audit coverage doesn't depend on every route author
    remembering to add it."""

    def __init__(self, db: Session):
        self.db = db

    def log(
        self,
        *,
        business_id: uuid.UUID,
        action: str,
        entity_type: str,
        user_id: uuid.UUID | None = None,
        user_email: str | None = None,
        entity_id: str | None = None,
        old_value: dict | None = None,
        new_value: dict | None = None,
        ip_address: str | None = None,
    ) -> None:
        self.db.add(
            AuditLog(
                business_id=business_id,
                user_id=user_id,
                user_email=user_email,
                action=action,
                entity_type=entity_type,
                entity_id=entity_id,
                old_value=old_value,
                new_value=new_value,
                ip_address=ip_address,
            )
        )
        self.db.flush()
