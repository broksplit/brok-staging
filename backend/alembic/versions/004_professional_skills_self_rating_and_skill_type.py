"""Rename years_experience -> self_rating and add skill_type.

Revision ID: 004
Revises: 003
Create Date: 2026-03-20
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "004"
down_revision: Union[str, None] = "003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1) Rename column (se presente).
    # Se la migrazione viene rieseguita in ambienti diversi, questa operazione
    # potrebbe fallire; qui assumiamo lo stato attuale: professional_skills.years_experience esiste.
    op.execute("ALTER TABLE professional_skills RENAME COLUMN years_experience TO self_rating")

    # 2) Clamp dei valori esistenti nel range 1..5 (il vecchio UI consentiva anche 0..10).
    op.execute(
        "UPDATE professional_skills "
        "SET self_rating = LEAST(5, GREATEST(1, self_rating))"
    )

    # 3) Rendi self_rating SMALLINT con default e NOT NULL.
    op.alter_column(
        "professional_skills",
        "self_rating",
        existing_type=sa.Integer(),
        type_=sa.SmallInteger(),
        nullable=False,
        server_default="3",
    )

    # 4) Check constraint.
    op.execute(
        "ALTER TABLE professional_skills "
        "ADD CONSTRAINT ck_professional_skills_self_rating_range "
        "CHECK (self_rating >= 1 AND self_rating <= 5)"
    )

    # 5) Aggiunge skill_type (richiesto dall'UI a tab).
    op.add_column(
        "professional_skills",
        sa.Column(
            "skill_type",
            sa.String(length=30),
            nullable=False,
            server_default="competenza_tecnica",
        ),
    )

    # Pulizia server_default se possibile (non obbligatoria per funzionalita').
    op.alter_column("professional_skills", "skill_type", server_default=None)

    # Indice (utilissimo per raggruppare e filtri futuri).
    op.create_index("idx_skills_skill_type", "professional_skills", ["skill_type"])


def downgrade() -> None:
    op.drop_index("idx_skills_skill_type", table_name="professional_skills")
    op.drop_constraint(
        "ck_professional_skills_self_rating_range", table_name="professional_skills", type_="check"
    )
    op.alter_column("professional_skills", "self_rating", server_default=None)
    op.alter_column(
        "professional_skills",
        "self_rating",
        existing_type=sa.SmallInteger(),
        type_=sa.Integer(),
        nullable=False,
    )
    op.execute("ALTER TABLE professional_skills RENAME COLUMN self_rating TO years_experience")
    op.drop_column("professional_skills", "skill_type")

