import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_business_id, require_permission
from app.core.database import get_db
from app.core.exceptions import NotFoundError
from app.core.responses import success
from app.models.product import Product, ProductStatus
from app.models.user import User
from app.repositories.product_repository import ProductRepository
from app.schemas.common import paginate_meta
from app.schemas.product import ProductCreateRequest, ProductRead, ProductUpdateRequest
from app.services.product_service import ProductService

router = APIRouter(prefix="/products", tags=["products"])


@router.get("")
def list_products(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    search: str | None = Query(default=None),
    category_id: uuid.UUID | None = Query(default=None),
    supplier_id: uuid.UUID | None = Query(default=None),
    status: ProductStatus | None = Query(default=None),
    low_stock_only: bool = Query(default=False),
    sort_by: str = Query(default="created_at", pattern="^(name|sku|selling_price|current_stock|created_at)$"),
    sort_dir: str = Query(default="desc", pattern="^(asc|desc)$"),
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("products:read")),
):
    repo = ProductRepository(db, business_id)
    column = getattr(repo.model, sort_by)
    order_by = column.asc() if sort_dir == "asc" else column.desc()

    filters = []
    if category_id is not None:
        filters.append(Product.category_id == category_id)
    if supplier_id is not None:
        filters.append(Product.supplier_id == supplier_id)
    if status is not None:
        filters.append(Product.status == status)
    if low_stock_only:
        filters.append(Product.current_stock <= Product.minimum_stock)

    items, total = repo.list(
        offset=(page - 1) * page_size, limit=page_size, order_by=order_by, filters=filters, search=search
    )
    return success(
        data=[ProductRead.from_model(p).model_dump(mode="json") for p in items],
        meta=paginate_meta(page, page_size, total).model_dump(),
    )


@router.get("/{product_id}")
def get_product(
    product_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    _: User = Depends(require_permission("products:read")),
):
    product = ProductRepository(db, business_id).get(product_id)
    if product is None:
        raise NotFoundError("Product not found")
    return success(data=ProductRead.from_model(product).model_dump(mode="json"))


@router.post("", status_code=201)
def create_product(
    data: ProductCreateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("products:create")),
):
    product = ProductService(db, business_id).create(data, actor)
    return success(data=ProductRead.from_model(product).model_dump(mode="json"))


@router.put("/{product_id}")
def update_product(
    product_id: uuid.UUID,
    data: ProductUpdateRequest,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("products:update")),
):
    product = ProductService(db, business_id).update(product_id, data, actor)
    return success(data=ProductRead.from_model(product).model_dump(mode="json"))


@router.delete("/{product_id}")
def delete_product(
    product_id: uuid.UUID,
    db: Session = Depends(get_db),
    business_id: uuid.UUID = Depends(get_current_business_id),
    actor: User = Depends(require_permission("products:delete")),
):
    ProductService(db, business_id).delete(product_id, actor)
    return success(data={"message": "Product deleted"})
