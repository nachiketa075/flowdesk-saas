"""phase 8: add businesses.postal_code

Revision ID: 65ad102b57fd
Revises: 489924959f4c
Create Date: 2026-09-15 14:44:18.113948

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '65ad102b57fd'
down_revision: Union[str, None] = '489924959f4c'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('businesses', sa.Column('postal_code', sa.String(length=10), nullable=True))


def downgrade() -> None:
    op.drop_column('businesses', 'postal_code')
