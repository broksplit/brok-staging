"""Modello profilo professionista e ricerca geografica."""

import uuid

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Float, Integer, Numeric, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class ProfessionalProfile(Base):
    """Profilo pubblico e parametri di ricerca per i professionisti."""

    __tablename__ = "professional_profiles"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
        unique=True,
    )

    bio = Column(Text, nullable=True)
    hourly_rate = Column(Numeric(8, 2), nullable=True)
    phone = Column(String(50), nullable=True)

    # Dati fiscali
    tax_regime = Column(String(20), nullable=True)  # forfettario, ordinario, altro
    ateco_code = Column(String(20), nullable=True)
    has_vat = Column(Boolean, nullable=True)
    primary_category = Column(String(100), nullable=True)
    primary_profession = Column(String(100), nullable=True)

    # Geolocalizzazione
    city = Column(String(100), nullable=True)
    country = Column(String(2), nullable=False, server_default="IT")
    latitude = Column(Float(precision=53), nullable=True)
    longitude = Column(Float(precision=53), nullable=True)
    search_radius_km = Column(Integer, nullable=True, server_default="50")

    # Disponibilita'
    is_available = Column(Boolean, nullable=False, server_default="true")
    availability_note = Column(String(200), nullable=True)

    # Profilo pubblico
    profile_slug = Column(String(100), nullable=True, unique=True)
    avatar_url = Column(String(512), nullable=True)
    portfolio_url = Column(String(512), nullable=True)
    linkedin_url = Column(String(512), nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    # Relazioni
    user = relationship("User", back_populates="professional_profile")
    skills = relationship(
        "ProfessionalSkill",
        back_populates="profile",
        cascade="all, delete-orphan",
    )

