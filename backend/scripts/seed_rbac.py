"""Seeds the fixed set of roles and permissions (see app.core.permissions).

Idempotent -- safe to run repeatedly (e.g. on every container start) since it
upserts by unique code/name rather than blindly inserting.

Usage: python -m scripts.seed_rbac
"""

from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.permissions import PERMISSIONS, ROLE_PERMISSIONS, RoleName
from app.models.rbac import Permission, Role


def seed_rbac() -> None:
    db = SessionLocal()
    try:
        code_to_permission: dict[str, Permission] = {}
        for code, description in PERMISSIONS:
            permission = db.execute(select(Permission).where(Permission.code == code)).scalar_one_or_none()
            if permission is None:
                permission = Permission(code=code, description=description)
                db.add(permission)
                db.flush()
            else:
                permission.description = description
            code_to_permission[code] = permission

        for role_name in RoleName:
            role = db.execute(select(Role).where(Role.name == role_name.value)).scalar_one_or_none()
            if role is None:
                role = Role(name=role_name.value)
                db.add(role)
                db.flush()

            granted_codes = set(ROLE_PERMISSIONS[role_name])
            role.permissions = [code_to_permission[code] for code in granted_codes]

        db.commit()
        print(f"Seeded {len(PERMISSIONS)} permissions and {len(RoleName)} roles.")
    finally:
        db.close()


if __name__ == "__main__":
    seed_rbac()
