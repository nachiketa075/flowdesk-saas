import uuid

from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.models.customer import Customer
from app.models.user import User
from app.repositories.customer_repository import CustomerRepository
from app.schemas.customer import CustomerCreateRequest, CustomerUpdateRequest
from app.services.audit_service import AuditService


class CustomerService:
    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id
        self.repo = CustomerRepository(db, business_id)
        self.audit = AuditService(db)

    def create(self, data: CustomerCreateRequest, actor: User) -> Customer:
        customer = self.repo.add(Customer(business_id=self.business_id, **data.model_dump()))
        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="create_customer",
            entity_type="customer",
            entity_id=str(customer.id),
            new_value={"name": customer.name, "email": customer.email},
        )
        self.db.commit()
        return customer

    def update(self, customer_id: uuid.UUID, data: CustomerUpdateRequest, actor: User) -> Customer:
        customer = self.repo.get(customer_id)
        if customer is None:
            raise NotFoundError("Customer not found")

        old_value = {"name": customer.name, "email": customer.email}
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(customer, field, value)
        self.db.flush()

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="update_customer",
            entity_type="customer",
            entity_id=str(customer.id),
            old_value=old_value,
            new_value={"name": customer.name, "email": customer.email},
        )
        self.db.commit()
        return customer

    def delete(self, customer_id: uuid.UUID, actor: User) -> None:
        customer = self.repo.get(customer_id)
        if customer is None:
            raise NotFoundError("Customer not found")

        self.repo.delete(customer)
        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="delete_customer",
            entity_type="customer",
            entity_id=str(customer_id),
        )
        self.db.commit()
