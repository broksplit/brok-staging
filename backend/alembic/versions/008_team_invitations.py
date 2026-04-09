"""Team invitations + estensioni team_members e notifications.

Revision ID: 008
Revises: 007
Create Date: 2026-03-25

- Nuova tabella team_invitations (proposta chief → collaboratore).
- team_members: invitation_id (FK), membership_status (active|removed).
  La colonna team_members.status esistente (es. pending da schema iniziale) resta invariata
  per compatibilità fino al refactor applicativo.
- notifications: colonna opzionale data (JSONB) per payload strutturato.
  La tabella notifications è già stata creata in 007.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID

revision: str = "008"
down_revision: Union[str, None] = "007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "team_invitations",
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
            "invited_user_id",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id"),
            nullable=False,
        ),
        sa.Column(
            "chief_id",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id"),
            nullable=False,
        ),
        sa.Column("proposed_percentage", sa.Numeric(5, 2), nullable=False),
        sa.Column("proposed_amount", sa.Numeric(12, 2), nullable=True),
        sa.Column("role", sa.String(100), nullable=True),
        sa.Column("message", sa.Text(), nullable=True),
        sa.Column(
            "status",
            sa.String(20),
            nullable=False,
            server_default="pending",
        ),
        sa.Column("counter_percentage", sa.Numeric(5, 2), nullable=True),
        sa.Column("response_message", sa.Text(), nullable=True),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "expires_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("(now() + interval '7 days')"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('pending','accepted','declined','countered','expired')",
            name="ck_team_invitations_status",
        ),
    )
    op.create_index(
        "ix_team_invitations_invited_status",
        "team_invitations",
        ["invited_user_id", "status"],
    )
    op.create_index(
        "ix_team_invitations_project_id",
        "team_invitations",
        ["project_id"],
    )

    op.add_column(
        "team_members",
        sa.Column(
            "invitation_id",
            UUID(as_uuid=True),
            sa.ForeignKey("team_invitations.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.add_column(
        "team_members",
        sa.Column(
            "membership_status",
            sa.String(20),
            nullable=False,
            server_default="active",
        ),
    )
    op.create_check_constraint(
        "ck_team_members_membership_status",
        "team_members",
        "membership_status IN ('active','removed')",
    )

    op.add_column("notifications", sa.Column("data", JSONB(astext_type=sa.Text()), nullable=True))
    op.create_index(
        "ix_notifications_user_read",
        "notifications",
        ["user_id", "read_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_notifications_user_read", table_name="notifications")
    op.drop_column("notifications", "data")

    op.drop_constraint("ck_team_members_membership_status", "team_members", type_="check")
    op.drop_column("team_members", "membership_status")
    op.drop_column("team_members", "invitation_id")

    op.drop_index("ix_team_invitations_project_id", table_name="team_invitations")
    op.drop_index("ix_team_invitations_invited_status", table_name="team_invitations")
    op.drop_table("team_invitations")
