import uuid

from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, NotFoundError
from app.models.category import Category
from app.models.user import User
from app.repositories.category_repository import CategoryRepository
from app.schemas.category import CategoryCreateRequest, CategoryUpdateRequest
from app.services.audit_service import AuditService


class CategoryService:
    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id
        self.repo = CategoryRepository(db, business_id)
        self.audit = AuditService(db)

    def create(self, data: CategoryCreateRequest, actor: User) -> Category:
        existing, _ = self.repo.list(filters=[Category.name == data.name], limit=1)
        if existing:
            raise ConflictError("A category with this name already exists")

        category = self.repo.add(Category(business_id=self.business_id, **data.model_dump()))
        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="create_category",
            entity_type="category",
            entity_id=str(category.id),
            new_value=data.model_dump(),
        )
        self.db.commit()
        return category

    def update(self, category_id: uuid.UUID, data: CategoryUpdateRequest, actor: User) -> Category:
        category = self.repo.get(category_id)
        if category is None:
            raise NotFoundError("Category not found")

        old_value = {"name": category.name, "description": category.description}
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(category, field, value)
        self.db.flush()

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="update_category",
            entity_type="category",
            entity_id=str(category.id),
            old_value=old_value,
            new_value={"name": category.name, "description": category.description},
        )
        self.db.commit()
        return category

    def delete(self, category_id: uuid.UUID, actor: User) -> None:
        category = self.repo.get(category_id)
        if category is None:
            raise NotFoundError("Category not found")

        self.repo.delete(category)
        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="delete_category",
            entity_type="category",
            entity_id=str(category_id),
        )
        self.db.commit()
