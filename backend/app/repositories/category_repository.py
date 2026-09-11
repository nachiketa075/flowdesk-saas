from app.models.category import Category
from app.repositories.base import TenantScopedRepository


class CategoryRepository(TenantScopedRepository[Category]):
    model = Category
    search_fields = ("name",)
