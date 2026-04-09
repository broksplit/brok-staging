"""Posizioni progetto (macro + specifico) e inviti multipli per slot.

Revision ID: 012
Revises: 011
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision: str = "012"
down_revision: Union[str, None] = "011"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "project_position_slots",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "project_id",
            UUID(as_uuid=True),
            sa.ForeignKey("projects.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("macro_category", sa.String(100), nullable=False),
        sa.Column("specific_role", sa.Text(), nullable=True),
        sa.Column("percentage", sa.Numeric(5, 2), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="open"),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index(
        "ix_project_position_slots_project_id",
        "project_position_slots",
        ["project_id"],
    )
    op.add_column(
        "team_invitations",
        sa.Column(
            "position_slot_id",
            UUID(as_uuid=True),
            sa.ForeignKey("project_position_slots.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.create_index(
        "ix_team_invitations_position_slot_id",
        "team_invitations",
        ["position_slot_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_team_invitations_position_slot_id", table_name="team_invitations")
    op.drop_column("team_invitations", "position_slot_id")
    op.drop_index("ix_project_position_slots_project_id", table_name="project_position_slots")
    op.drop_table("project_position_slots")
