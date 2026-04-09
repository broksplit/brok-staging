"""Tabella project_documents per file condivisi nel team.

Revision ID: 009
Revises: 008
Create Date: 2026-03-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision: str = "009"
down_revision: Union[str, None] = "008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "project_documents",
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
            "uploaded_by",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id"),
            nullable=False,
        ),
        sa.Column("filename", sa.String(255), nullable=False),
        sa.Column("stored_filename", sa.String(255), nullable=False),
        sa.Column("file_size", sa.BigInteger(), nullable=False),
        sa.Column("mime_type", sa.String(100), nullable=False),
        sa.Column(
            "file_category",
            sa.String(30),
            nullable=False,
            server_default="altro",
        ),
        sa.Column("display_name", sa.String(255), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column(
            "visible_to",
            sa.String(20),
            nullable=False,
            server_default="team",
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "file_category IN ('contratto','brief','consegna','fattura','immagine','cad','altro')",
            name="ck_project_documents_category",
        ),
        sa.CheckConstraint(
            "visible_to IN ('team','chief_only')",
            name="ck_project_documents_visible_to",
        ),
    )
    op.create_index(
        "idx_documents_project",
        "project_documents",
        ["project_id"],
    )
    op.create_index(
        "idx_documents_uploader",
        "project_documents",
        ["uploaded_by"],
    )


def downgrade() -> None:
    op.drop_index("idx_documents_uploader", table_name="project_documents")
    op.drop_index("idx_documents_project", table_name="project_documents")
    op.drop_table("project_documents")
