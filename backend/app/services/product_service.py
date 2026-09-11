import uuid

from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, NotFoundError, ValidationAppError
from app.models.product import Product
from app.models.user import User
from app.repositories.category_repository import CategoryRepository
from app.repositories.product_repository import ProductRepository
from app.repositories.supplier_repository import SupplierRepository
from app.schemas.product import ProductCreateRequest, ProductUpdateRequest
from app.services.audit_service import AuditService


class ProductService:
    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id
        self.repo = ProductRepository(db, business_id)
        self.category_repo = CategoryRepository(db, business_id)
        self.supplier_repo = SupplierRepository(db, business_id)
        self.audit = AuditService(db)

    def _validate_references(self, category_id: uuid.UUID | None, supplier_id: uuid.UUID | None) -> None:
        # category_id/supplier_id are client-supplied UUIDs; without this check a
        # request could reference another tenant's row and the FK alone wouldn't
        # catch it (the id merely has to exist somewhere in the table).
        if category_id is not None and self.category_repo.get(category_id) is None:
            raise ValidationAppError("category_id does not refer to a category in this business")
        if supplier_id is not None and self.supplier_repo.get(supplier_id) is None:
            raise ValidationAppError("supplier_id does not refer to a supplier in this business")

    def _assert_sku_available(self, sku: str, exclude_id: uuid.UUID | None = None) -> None:
        existing, _ = self.repo.list(filters=[Product.sku == sku], limit=1)
        if existing and (exclude_id is None or existing[0].id != exclude_id):
            raise ConflictError("A product with this SKU already exists")

    def create(self, data: ProductCreateRequest, actor: User) -> Product:
        self._assert_sku_available(data.sku)
        self._validate_references(data.category_id, data.supplier_id)

        product = self.repo.add(Product(business_id=self.business_id, **data.model_dump()))
        self.db.refresh(product, attribute_names=["category", "supplier"])

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="create_product",
            entity_type="product",
            entity_id=str(product.id),
            new_value={"sku": product.sku, "name": product.name},
        )
        self.db.commit()
        return product

    def update(self, product_id: uuid.UUID, data: ProductUpdateRequest, actor: User) -> Product:
        product = self.repo.get(product_id)
        if product is None:
            raise NotFoundError("Product not found")

        changes = data.model_dump(exclude_unset=True)
        if "sku" in changes:
            self._assert_sku_available(changes["sku"], exclude_id=product.id)
        if "category_id" in changes or "supplier_id" in changes:
            self._validate_references(
                changes.get("category_id", product.category_id),
                changes.get("supplier_id", product.supplier_id),
            )

        old_value = {"name": product.name, "selling_price": float(product.selling_price)}
        for field, value in changes.items():
            setattr(product, field, value)
        self.db.flush()
        self.db.refresh(product, attribute_names=["category", "supplier"])

        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="update_product",
            entity_type="product",
            entity_id=str(product.id),
            old_value=old_value,
            new_value={"name": product.name, "selling_price": float(product.selling_price)},
        )
        self.db.commit()
        return product

    def delete(self, product_id: uuid.UUID, actor: User) -> None:
        product = self.repo.get(product_id)
        if product is None:
            raise NotFoundError("Product not found")

        self.repo.delete(product)
        self.audit.log(
            business_id=self.business_id,
            user_id=actor.id,
            user_email=actor.email,
            action="delete_product",
            entity_type="product",
            entity_id=str(product_id),
        )
        self.db.commit()
