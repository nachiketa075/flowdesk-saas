import uuid

from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.models.supplier import Supplier
from app.models.user import User
from app.repositories.supplier_repository import SupplierRepository
from app.schemas.supplier import SupplierCreateRequest, SupplierUpdateRequest
from app.services.audit_service import AuditService


class SupplierService:
    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id
        self.repo = SupplierRepository(db, business_id)
        self.audit = AuditService(db)

    def create(self, data: SupplierCreateRequest, actor: User) -> Supplier:
        supplier = self.repo.add(Supplier(business_id=self.business_id, **data.model_dump()))
        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="create_supplier",
            entity_type="supplier",
            entity_id=str(supplier.id),
            new_value={"name": supplier.name},
        )
        self.db.commit()
        return supplier

    def update(self, supplier_id: uuid.UUID, data: SupplierUpdateRequest, actor: User) -> Supplier:
        supplier = self.repo.get(supplier_id)
        if supplier is None:
            raise NotFoundError("Supplier not found")

        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(supplier, field, value)
        self.db.flush()

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="update_supplier",
            entity_type="supplier",
            entity_id=str(supplier.id),
        )
        self.db.commit()
        return supplier

    def delete(self, supplier_id: uuid.UUID, actor: User) -> None:
        supplier = self.repo.get(supplier_id)
        if supplier is None:
            raise NotFoundError("Supplier not found")

        self.repo.delete(supplier)
        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="delete_supplier",
            entity_type="supplier",
            entity_id=str(supplier_id),
        )
        self.db.commit()
