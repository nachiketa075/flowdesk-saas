import uuid
from typing import Generic, TypeVar

from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.core.database import Base

ModelT = TypeVar("ModelT", bound=Base)


class TenantScopedRepository(Generic[ModelT]):
    """Base repository for any table with a `business_id` column.

    Every read/write goes through here so tenant isolation is enforced in one
    place instead of being re-implemented (and possibly forgotten) per router.
    """

    model: type[ModelT]
    search_fields: tuple[str, ...] = ()

    def __init__(self, db: Session, business_id: uuid.UUID):
        self.db = db
        self.business_id = business_id

    def _base_query(self) -> Select:
        return select(self.model).where(self.model.business_id == self.business_id)

    def get(self, id: uuid.UUID) -> ModelT | None:
        return self.db.execute(self._base_query().where(self.model.id == id)).scalar_one_or_none()

    def exists(self, id: uuid.UUID) -> bool:
        return self.get(id) is not None

    def list(
        self,
        *,
        offset: int = 0,
        limit: int = 20,
        order_by=None,
        filters: list | None = None,
        search: str | None = None,
    ) -> tuple[list[ModelT], int]:
        query = self._base_query()
        if filters:
            for condition in filters:
                query = query.where(condition)

        if search and self.search_fields:
            pattern = f"%{search}%"
            query = query.where(
                or_(*[getattr(self.model, field).ilike(pattern) for field in self.search_fields])
            )

        total = self.db.execute(
            select(func.count()).select_from(query.with_only_columns(self.model.id).subquery())
        ).scalar_one()

        if order_by is not None:
            query = query.order_by(order_by)
        query = query.offset(offset).limit(limit)

        items = list(self.db.execute(query).scalars().all())
        return items, total

    def add(self, instance: ModelT) -> ModelT:
        self.db.add(instance)
        self.db.flush()
        return instance

    def delete(self, instance: ModelT) -> None:
        self.db.delete(instance)
        self.db.flush()
