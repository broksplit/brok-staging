"""Add professional user fields.

Revision ID: 002
Revises: 001
Create Date: 2026-03-19
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "002"
down_revision: Union[str, None] = "001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("profession_type", sa.String(length=100), nullable=True))
    op.add_column("users", sa.Column("skills", sa.Text(), nullable=True))
    op.add_column("users", sa.Column("location_city", sa.String(length=120), nullable=True))
    op.add_column("users", sa.Column("location_region", sa.String(length=120), nullable=True))
    op.add_column("users", sa.Column("location_country", sa.String(length=120), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "location_country")
    op.drop_column("users", "location_region")
    op.drop_column("users", "location_city")
    op.drop_column("users", "skills")
    op.drop_column("users", "profession_type")
