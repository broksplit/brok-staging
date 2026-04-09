"""Add professional profiles and skills for advanced search.

Revision ID: 003
Revises: 002
Create Date: 2026-03-20
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "003"
down_revision: Union[str, None] = "002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Le tabelle potrebbero gia' esistere (es. creati manualmente o da tentativi precedenti).
    # In tal caso creiamo solo gli indici mancanti per performance.
    op.execute(
        "CREATE INDEX IF NOT EXISTS idx_profiles_lat_lon "
        "ON professional_profiles (latitude, longitude)"
    )
    op.execute("CREATE INDEX IF NOT EXISTS idx_profiles_radius ON professional_profiles (search_radius_km)")
    op.execute(
        "CREATE INDEX IF NOT EXISTS idx_profiles_available ON professional_profiles (is_available)"
    )

    op.execute("CREATE INDEX IF NOT EXISTS idx_skills_skill ON professional_skills (skill)")
    op.execute("CREATE INDEX IF NOT EXISTS idx_skills_category ON professional_skills (category)")
    op.execute("CREATE INDEX IF NOT EXISTS idx_skills_profile ON professional_skills (profile_id)")


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS idx_skills_profile")
    op.execute("DROP INDEX IF EXISTS idx_skills_category")
    op.execute("DROP INDEX IF EXISTS idx_skills_skill")
    op.execute("DROP INDEX IF EXISTS idx_profiles_available")
    op.execute("DROP INDEX IF EXISTS idx_profiles_radius")
    op.execute("DROP INDEX IF EXISTS idx_profiles_lat_lon")

