"""Add phone, tax_regime, ateco, category to professional_profiles.

Revision ID: 005
Revises: 004
Create Date: 2026-03-19

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "005"
down_revision: Union[str, None] = "004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "professional_profiles",
        sa.Column("phone", sa.String(length=50), nullable=True),
    )
    op.add_column(
        "professional_profiles",
        sa.Column("tax_regime", sa.String(length=20), nullable=True),
    )
    op.add_column(
        "professional_profiles",
        sa.Column("ateco_code", sa.String(length=20), nullable=True),
    )
    op.add_column(
        "professional_profiles",
        sa.Column("has_vat", sa.Boolean(), nullable=True),
    )
    op.add_column(
        "professional_profiles",
        sa.Column("primary_category", sa.String(length=100), nullable=True),
    )
    op.add_column(
        "professional_profiles",
        sa.Column("primary_profession", sa.String(length=100), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("professional_profiles", "primary_profession")
    op.drop_column("professional_profiles", "primary_category")
    op.drop_column("professional_profiles", "has_vat")
    op.drop_column("professional_profiles", "ateco_code")
    op.drop_column("professional_profiles", "tax_regime")
    op.drop_column("professional_profiles", "phone")
