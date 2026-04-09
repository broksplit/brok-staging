"""Schemi Pydantic per profilo professionista e competenze."""

from __future__ import annotations

from decimal import Decimal

from pydantic import BaseModel, Field


class ProfileUpdateRequest(BaseModel):
    """Aggiornamento profilo professionista autenticato.

    Se lat/lng non sono presenti ma viene fornita `city`, il backend geocodifica la città.
    """

    bio: str | None = None
    hourly_rate: Decimal | None = None
    phone: str | None = None

    tax_regime: str | None = None
    ateco_code: str | None = None
    has_vat: bool | None = None
    vat_number: str | None = None
    primary_category: str | None = None
    primary_profession: str | None = None

    city: str | None = None
    country: str | None = None  # default lato server

    latitude: float | None = None
    longitude: float | None = None
    search_radius_km: int | None = None

    is_available: bool | None = None
    availability_note: str | None = None

    avatar_url: str | None = None
    portfolio_url: str | None = None
    linkedin_url: str | None = None


class SkillIn(BaseModel):
    skill: str
    # Valori attesi: "software" | "specializzazione" | "competenza_tecnica"
    skill_type: str
    self_rating: int = Field(default=3, ge=1, le=5)


class ProfileSkillsUpdateRequest(BaseModel):
    """Aggiornamento competenze per una singola professione selezionata."""

    category: str
    profession: str
    skills: list[SkillIn]


class ProfileSkillResponse(BaseModel):
    category: str
    subcategory: str
    skill: str
    skill_type: str
    self_rating: int


class ProfessionalProfileMeResponse(BaseModel):
    user_id: str
    profile_slug: str | None
    bio: str | None
    hourly_rate: Decimal | None
    phone: str | None

    tax_regime: str | None
    ateco_code: str | None
    has_vat: bool | None
    primary_category: str | None
    primary_profession: str | None

    city: str | None
    country: str | None
    latitude: float | None
    longitude: float | None
    search_radius_km: int | None

    is_available: bool
    availability_note: str | None

    avatar_url: str | None
    portfolio_url: str | None
    linkedin_url: str | None


class ProfessionalProfileMeWithSkillsResponse(ProfessionalProfileMeResponse):
    skills: list[ProfileSkillResponse] = []


class ProfessionalProfilePublicResponse(BaseModel):
    user_id: str
    full_name: str
    profile_slug: str
    primary_profession: str | None = None

    bio: str | None
    hourly_rate: Decimal | None

    city: str | None
    country: str | None
    latitude: float | None
    longitude: float | None
    search_radius_km: int | None

    is_available: bool
    availability_note: str | None

    avatar_url: str | None
    portfolio_url: str | None
    linkedin_url: str | None
    skills: list[ProfileSkillResponse] = []

