from typing import Generic, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class PaginationMeta(BaseModel):
    page: int
    page_size: int
    total: int
    total_pages: int


class PaginatedResponse(BaseModel, Generic[T]):
    items: list[T]
    meta: PaginationMeta


class KPIValue(BaseModel, Generic[T]):
    value: T
    previous_value: T | None
    change_pct: float | None


def paginate_meta(page: int, page_size: int, total: int) -> PaginationMeta:
    total_pages = (total + page_size - 1) // page_size if page_size else 0
    return PaginationMeta(page=page, page_size=page_size, total=total, total_pages=total_pages)
