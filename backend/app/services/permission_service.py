"""In-memory cache of role -> permission codes, backed by the roles/permissions
tables. Rebuilt at startup and whenever role permissions are edited, so a
request-time permission check never has to hit the database."""

import threading

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.rbac import Role

_lock = threading.Lock()
_cache: dict[str, set[str]] = {}


def refresh_permission_cache(db: Session) -> None:
    roles = db.execute(select(Role)).unique().scalars().all()
    with _lock:
        _cache.clear()
        for role in roles:
            _cache[role.name] = {p.code for p in role.permissions}


def get_permissions_for_role(role_name: str) -> set[str]:
    with _lock:
        return set(_cache.get(role_name, set()))


def role_has_permission(role_name: str, permission_code: str) -> bool:
    with _lock:
        return permission_code in _cache.get(role_name, set())
