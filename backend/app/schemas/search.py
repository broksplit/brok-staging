"""Schemi Pydantic per ricerca professionisti."""

from __future__ import annotations

from decimal import Decimal

from pydantic import BaseModel, Field


class ProfessionalSearchRequest(BaseModel):
    latitude: float
    longitude: float

    name: str | None = None  # Ricerca per nome (ILIKE su full_name)

    skills: list[str] = []
    categories: list[str] = []
    subcategories: list[str] = []

    # legacy field (prima del passaggio alle stelle): lo trattiamo come min_rating
    min_years_experience: int | None = Field(default=None, ge=0, le=10)
    min_rating: int | None = Field(default=None, ge=1, le=5)
    only_available: bool = True
    max_distance_km: float | None = Field(default=None, gt=0)

    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=50)


class ProfessionalSearchSkill(BaseModel):
    category: str
    subcategory: str
    skill: str
    skill_type: str
    self_rating: int


class ProfessionalSearchResult(BaseModel):
    user_id: str
    full_name: str
    primary_profession: str | None = None
    profile_slug: str | None
    avatar_url: str | None
    city: str | None
    distance_km: float
    search_radius_km: int | None
    hourly_rate: Decimal | None
    is_available: bool
    availability_note: str | None

    skills: list[ProfessionalSearchSkill] = []
    skills_match_count: int = 0


class ProfessionalSearchResponse(BaseModel):
    total: int
    page: int
    results: list[ProfessionalSearchResult]


class SkillSuggestionItem(BaseModel):
    category: str
    subcategory: str
    skill: str

