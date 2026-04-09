"""Allinea project_timeline_events allo schema nominale + tabella project_milestones.

Revision ID: 011
Revises: 010
Create Date: 2026-03-25

- Rinomina: actor_user_id→actor_id, body→description, payload→metadata
- title VARCHAR(200)
- Indice (project_id, created_at DESC)
- Nuova tabella project_milestones
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision: str = "011"
down_revision: Union[str, None] = "010"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TABLE project_timeline_events RENAME COLUMN actor_user_id TO actor_id")
    op.execute("ALTER TABLE project_timeline_events RENAME COLUMN body TO description")
    op.execute("ALTER TABLE project_timeline_events RENAME COLUMN payload TO metadata")
    op.execute("UPDATE project_timeline_events SET title = LEFT(title, 200) WHERE length(title) > 200")
    op.execute("ALTER TABLE project_timeline_events ALTER COLUMN title TYPE VARCHAR(200)")

    op.drop_index("idx_timeline_project", table_name="project_timeline_events")
    op.execute(
        "CREATE INDEX idx_timeline_project_created ON project_timeline_events (project_id, created_at DESC)"
    )

    op.create_table(
        "project_milestones",
        sa.Column(
            "id",
            UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "project_id",
            UUID(as_uuid=True),
            sa.ForeignKey("projects.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "created_by",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("due_date", sa.Date(), nullable=True),
        sa.Column("is_completed", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "completed_by",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            onupdate=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("idx_milestones_project", "project_milestones", ["project_id"])


def downgrade() -> None:
    op.drop_index("idx_milestones_project", table_name="project_milestones")
    op.drop_table("project_milestones")

    op.execute("DROP INDEX IF EXISTS idx_timeline_project_created")
    op.create_index("idx_timeline_project", "project_timeline_events", ["project_id"])

    op.execute("ALTER TABLE project_timeline_events ALTER COLUMN title TYPE VARCHAR(512)")
    op.execute("ALTER TABLE project_timeline_events RENAME COLUMN metadata TO payload")
    op.execute("ALTER TABLE project_timeline_events RENAME COLUMN description TO body")
    op.execute("ALTER TABLE project_timeline_events RENAME COLUMN actor_id TO actor_user_id")
