"""Modello competenze professionista per filtri di ricerca."""

import uuid

from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, SmallInteger, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class ProfessionalSkill(Base):
    """Competenza (category/subcategory/skill) associata a un profilo."""

    __tablename__ = "professional_skills"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    profile_id = Column(
        UUID(as_uuid=True),
        ForeignKey("professional_profiles.id"),
        nullable=False,
    )

    category = Column(String(50), nullable=False)
    subcategory = Column(String(50), nullable=False)
    skill = Column(String(100), nullable=False)
    skill_type = Column(
        String(30),
        nullable=False,
        server_default="competenza_tecnica",
    )
    self_rating = Column(
        SmallInteger,
        nullable=False,
        server_default="3",
    )

    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relazioni
    profile = relationship("ProfessionalProfile", back_populates="skills")

    __table_args__ = (
        UniqueConstraint(
            "profile_id",
            "skill",
            name="uq_professional_skills_profile_id_skill",
        ),
        CheckConstraint(
            "self_rating >= 1 AND self_rating <= 5",
            name="ck_professional_skills_self_rating_range",
        ),
    )

