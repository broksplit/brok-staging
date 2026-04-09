"""Router profilo professionista (geolocalizzazione + competenze)."""

from __future__ import annotations

import os
import re
import shutil
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.constants.skills import SKILLS_CATALOG
from app.database import get_db
from app.models import ProfessionalProfile, ProfessionalSkill, User
from app.routers.dependencies import get_current_user
from app.schemas.profile import (
    ProfileSkillResponse,
    ProfileSkillsUpdateRequest,
    ProfileUpdateRequest,
    ProfessionalProfileMeResponse,
    ProfessionalProfileMeWithSkillsResponse,
    ProfessionalProfilePublicResponse,
)
from app.services.geocoding_service import geocode_city

router = APIRouter()

# backend/uploads/avatars
_BACKEND_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
AVATARS_DIR = os.path.join(_BACKEND_ROOT, "uploads", "avatars")
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}
MAX_AVATAR_SIZE = 5 * 1024 * 1024  # 5MB


def _slugify(value: str) -> str:
    value_clean = (value or "").strip().lower()
    value_clean = re.sub(r"[^a-z0-9]+", "-", value_clean)
    value_clean = re.sub(r"-{2,}", "-", value_clean).strip("-")
    return value_clean or "profilo"


def _make_unique_profile_slug(full_name: str, user_id: str) -> str:
    # Un suffisso rende lo slug sempre univoco anche in caso di nomi simili.
    return f"{_slugify(full_name)}-{user_id[:8]}"


@router.put("/me", response_model=ProfessionalProfileMeResponse)
async def update_my_profile(
    body: ProfileUpdateRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(select(ProfessionalProfile).where(ProfessionalProfile.user_id == user.id))
    profile = result.scalar_one_or_none()
    if not profile:
        profile = ProfessionalProfile(
            user_id=user.id,
            country=body.country or "IT",
            is_available=body.is_available if body.is_available is not None else True,
            search_radius_km=body.search_radius_km if body.search_radius_km is not None else 50,
        )
        profile.profile_slug = _make_unique_profile_slug(user.full_name, str(user.id))
        db.add(profile)
        await db.flush()

    data = body.model_dump(exclude_unset=True)

    # Country: serve per geocodifica; se non arriva in payload, usiamo il valore gia' presente o IT.
    country = data.get("country") or profile.country or "IT"

    lat_provided = "latitude" in data
    lon_provided = "longitude" in data

    if lat_provided or lon_provided:
        if data.get("latitude") is None or data.get("longitude") is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Inserisci sia latitudine che longitudine (oppure non fornire entrambi).",
            )
    else:
        # Se non sono presenti lat/lng ma abbiamo una citta', geocodifichiamo.
        if "city" in data and data.get("city"):
            coords = await geocode_city(data["city"], country=country)
            if not coords:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Impossibile geocodificare la citta'. Verifica il nome e riprova.",
                )
            data["latitude"], data["longitude"] = coords

    # vat_number va sul User, non sul Profile
    vat_number = data.pop("vat_number", None)
    if vat_number is not None:
        result = await db.execute(select(User).where(User.id == user.id))
        user_row = result.scalar_one()
        user_row.vat_number = vat_number.strip() or None
        await db.flush()

    # Assicura profile_slug se mancante
    if not profile.profile_slug:
        profile.profile_slug = _make_unique_profile_slug(user.full_name, str(user.id))

    # Aggiorna solo i campi presenti nel payload.
    for key, value in data.items():
        if hasattr(profile, key):
            setattr(profile, key, value)

    # Assicura coerenza su country se era presente in payload o serve per geocoding.
    if "country" in data:
        profile.country = data["country"] or "IT"
    else:
        profile.country = country

    await db.flush()
    await db.refresh(profile)

    return ProfessionalProfileMeResponse(
        user_id=str(profile.user_id),
        profile_slug=profile.profile_slug,
        bio=profile.bio,
        hourly_rate=profile.hourly_rate,
        phone=profile.phone,
        tax_regime=profile.tax_regime,
        ateco_code=profile.ateco_code,
        has_vat=profile.has_vat,
        primary_category=profile.primary_category,
        primary_profession=profile.primary_profession,
        city=profile.city,
        country=profile.country,
        latitude=profile.latitude,
        longitude=profile.longitude,
        search_radius_km=profile.search_radius_km,
        is_available=profile.is_available,
        availability_note=profile.availability_note,
        avatar_url=profile.avatar_url,
        portfolio_url=profile.portfolio_url,
        linkedin_url=profile.linkedin_url,
    )


@router.get("/me", response_model=ProfessionalProfileMeWithSkillsResponse)
async def get_my_profile(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(select(ProfessionalProfile).where(ProfessionalProfile.user_id == user.id))
    profile = result.scalar_one_or_none()
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profilo professionista non trovato. Compila il profilo prima di procedere.",
        )

    # Backfill profile_slug se mancante (profili creati prima della feature)
    if not profile.profile_slug:
        profile.profile_slug = _make_unique_profile_slug(user.full_name, str(user.id))
        await db.commit()
        await db.refresh(profile)

    skills_result = await db.execute(
        select(ProfessionalSkill).where(ProfessionalSkill.profile_id == profile.id).order_by(
            ProfessionalSkill.self_rating.desc()
        )
    )
    skills = skills_result.scalars().all()

    return ProfessionalProfileMeWithSkillsResponse(
        user_id=str(profile.user_id),
        profile_slug=profile.profile_slug,
        bio=profile.bio,
        hourly_rate=profile.hourly_rate,
        phone=profile.phone,
        tax_regime=profile.tax_regime,
        ateco_code=profile.ateco_code,
        has_vat=profile.has_vat,
        primary_category=profile.primary_category,
        primary_profession=profile.primary_profession,
        city=profile.city,
        country=profile.country,
        latitude=profile.latitude,
        longitude=profile.longitude,
        search_radius_km=profile.search_radius_km,
        is_available=profile.is_available,
        availability_note=profile.availability_note,
        avatar_url=profile.avatar_url,
        portfolio_url=profile.portfolio_url,
        linkedin_url=profile.linkedin_url,
        skills=[
            ProfileSkillResponse(
                category=s.category,
                subcategory=s.subcategory,
                skill=s.skill,
                skill_type=s.skill_type,
                self_rating=s.self_rating,
            )
            for s in skills
        ],
    )


@router.put("/me/skills", response_model=list[ProfileSkillResponse])
async def update_my_profile_skills(
    body: ProfileSkillsUpdateRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(select(ProfessionalProfile).where(ProfessionalProfile.user_id == user.id))
    profile = result.scalar_one_or_none()
    if not profile:
        profile = ProfessionalProfile(
            user_id=user.id,
            country="IT",
            is_available=True,
            search_radius_km=50,
        )
        profile.profile_slug = _make_unique_profile_slug(user.full_name, str(user.id))
        db.add(profile)
        await db.flush()

    cat = body.category
    subcat = body.profession

    allowed_categories = SKILLS_CATALOG.keys()
    if cat not in allowed_categories:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Categoria non valida: {cat}",
        )
    allowed_subs = SKILLS_CATALOG[cat].keys()
    if subcat not in allowed_subs:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Professione non valida per la categoria selezionata: {subcat}",
        )

    allowed_skills = set(SKILLS_CATALOG[cat][subcat])

    allowed_skill_types = {"software", "specializzazione", "competenza_tecnica"}

    seen_skills: set[str] = set()
    to_insert: list[ProfessionalSkill] = []

    for item in body.skills:
        if item.skill in seen_skills:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Skill duplicata nel payload: {item.skill}",
            )

        if item.skill not in allowed_skills:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Skill non valida per la categoria/professione selezionate: {item.skill}",
            )

        if item.skill_type not in allowed_skill_types:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"skill_type non valido: {item.skill_type}",
            )

        seen_skills.add(item.skill)
        to_insert.append(
            ProfessionalSkill(
                profile_id=profile.id,
                category=cat,
                subcategory=subcat,
                skill=item.skill,
                skill_type=item.skill_type,
                self_rating=item.self_rating,
            )
        )

    # Sostituzione completa (per il profilo): rimuoviamo e reinseriamo.
    await db.execute(delete(ProfessionalSkill).where(ProfessionalSkill.profile_id == profile.id))
    for row in to_insert:
        db.add(row)

    await db.flush()

    return [
        ProfileSkillResponse(
            category=row.category,
            subcategory=row.subcategory,
            skill=row.skill,
            skill_type=row.skill_type,
            self_rating=row.self_rating,
        )
        for row in to_insert
    ]


@router.post("/me/avatar", response_model=ProfessionalProfileMeResponse)
async def upload_avatar(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Carica avatar del profilo. Accetta jpg, png, gif, webp. Max 5MB."""
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Formato non supportato. Usa JPG, PNG, GIF o WebP.",
        )
    content = await file.read()
    if len(content) > MAX_AVATAR_SIZE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File troppo grande. Massimo 5MB.",
        )
    os.makedirs(AVATARS_DIR, exist_ok=True)
    filename = f"{user.id}{ext}"
    filepath = os.path.join(AVATARS_DIR, filename)
    with open(filepath, "wb") as f:
        f.write(content)
    avatar_url = f"/uploads/avatars/{filename}"

    result = await db.execute(select(ProfessionalProfile).where(ProfessionalProfile.user_id == user.id))
    profile = result.scalar_one_or_none()
    if not profile:
        profile = ProfessionalProfile(
            user_id=user.id,
            country="IT",
            is_available=True,
            search_radius_km=50,
        )
        profile.profile_slug = _make_unique_profile_slug(user.full_name, str(user.id))
        db.add(profile)
        await db.flush()
    profile.avatar_url = avatar_url
    await db.flush()
    await db.refresh(profile)

    return ProfessionalProfileMeResponse(
        user_id=str(profile.user_id),
        profile_slug=profile.profile_slug,
        bio=profile.bio,
        hourly_rate=profile.hourly_rate,
        phone=profile.phone,
        tax_regime=profile.tax_regime,
        ateco_code=profile.ateco_code,
        has_vat=profile.has_vat,
        primary_category=profile.primary_category,
        primary_profession=profile.primary_profession,
        city=profile.city,
        country=profile.country,
        latitude=profile.latitude,
        longitude=profile.longitude,
        search_radius_km=profile.search_radius_km,
        is_available=profile.is_available,
        availability_note=profile.availability_note,
        avatar_url=profile.avatar_url,
        portfolio_url=profile.portfolio_url,
        linkedin_url=profile.linkedin_url,
    )


@router.get("/{slug}", response_model=ProfessionalProfilePublicResponse)
async def get_public_profile(
    slug: str,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(ProfessionalProfile)
        .where(ProfessionalProfile.profile_slug == slug)
        .options()
    )
    profile = result.scalar_one_or_none()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profilo non trovato")

    skills_result = await db.execute(
        select(ProfessionalSkill).where(ProfessionalSkill.profile_id == profile.id).order_by(
            ProfessionalSkill.self_rating.desc()
        )
    )
    skills = skills_result.scalars().all()

    # Carica user per full_name
    user_result = await db.execute(select(User).where(User.id == profile.user_id))
    user = user_result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Utente non trovato")

    return ProfessionalProfilePublicResponse(
        user_id=str(profile.user_id),
        full_name=user.full_name,
        profile_slug=profile.profile_slug or slug,
        primary_profession=profile.primary_profession,
        bio=profile.bio,
        hourly_rate=profile.hourly_rate,
        city=profile.city,
        country=profile.country,
        latitude=profile.latitude,
        longitude=profile.longitude,
        search_radius_km=profile.search_radius_km,
        is_available=profile.is_available,
        availability_note=profile.availability_note,
        avatar_url=profile.avatar_url,
        portfolio_url=profile.portfolio_url,
        linkedin_url=profile.linkedin_url,
        skills=[
            ProfileSkillResponse(
                category=s.category,
                subcategory=s.subcategory,
                skill=s.skill,
                skill_type=s.skill_type,
                self_rating=s.self_rating,
            )
            for s in skills
        ],
    )

