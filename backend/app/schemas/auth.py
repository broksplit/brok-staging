"""Schemas per autenticazione."""

from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=72)
    full_name: str
    profession_type: str
    skills: list[str] = []
    location_city: str
    location_region: str | None = None
    location_country: str = "Italia"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class RefreshRequest(BaseModel):
    refresh_token: str


class UpdateMeRequest(BaseModel):
    full_name: str | None = None


class UserResponse(BaseModel):
    id: str
    email: str
    full_name: str
    profession_type: str | None
    skills: list[str] = []
    location_city: str | None
    location_region: str | None
    location_country: str | None
    stripe_account_id: str | None
    stripe_account_status: str
    vat_number: str | None
    is_forfettario: bool


class UserSearchResponse(BaseModel):
    id: str
    full_name: str
    email: str
    profession_type: str | None
    skills: list[str] = []
    location_city: str | None
    location_region: str | None


class RegisterForTeamRequest(BaseModel):
    """Registra un nuovo utente per aggiungerlo al team (usato da Split Veloce)."""

    email: EmailStr
    password: str = Field(min_length=6, max_length=72)
    full_name: str = Field(min_length=1)


class RegisterForTeamResponse(BaseModel):
    """Risposta registrazione per team: solo dati utente, senza token."""

    id: str
    email: str
    full_name: str
    stripe_account_status: str = "pending"


class UserSearchProfessionalItem(BaseModel):
    """Risultato ricerca professionisti per Team Builder (ricerca rapida nome/skill/città)."""

    user_id: str
    full_name: str
    profile_slug: str | None
    avatar_url: str | None
    city: str | None
    top_skills: list[str] = []
    top_skill_ratings: list[int] = []
    hourly_rate: float | None
    is_available: bool = True
    profession: str | None = None


def parse_skills(skills_raw: str | None) -> list[str]:
    if not skills_raw:
        return []
    return [s.strip() for s in skills_raw.split(",") if s.strip()]
