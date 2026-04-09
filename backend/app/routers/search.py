"""Router ricerca professionisti + autocomplete filtri skills."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
import sqlalchemy as sa
from sqlalchemy import case, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.constants.skills import SKILLS_CATALOG
from app.database import get_db
from app.models import ProfessionalProfile, ProfessionalSkill, User
from app.schemas.search import (
    ProfessionalSearchResponse,
    ProfessionalSearchRequest,
    SkillSuggestionItem,
)

router = APIRouter()


def _haversine_distance_km(profile_lat: Any, profile_lon: Any, search_lat: float, search_lon: float):
    """Haversine distance (km) - compatibile con PostgreSQL."""
    # Clamp per evitare errori numerici in acos.
    inner = (
        func.cos(func.radians(search_lat))
        * func.cos(func.radians(profile_lat))
        * func.cos(func.radians(profile_lon) - func.radians(search_lon))
        + func.sin(func.radians(search_lat)) * func.sin(func.radians(profile_lat))
    )
    clamped = func.least(1.0, func.greatest(-1.0, inner))
    return 6371.0 * func.acos(clamped)


@router.post("/professionals", response_model=ProfessionalSearchResponse)
async def search_professionals(
    body: ProfessionalSearchRequest,
    db: AsyncSession = Depends(get_db),
):
    if body.latitude is None or body.longitude is None:
        raise HTTPException(status_code=400, detail="Latitudine e longitudine sono obbligatorie per la ricerca.")

    # Normalizza input filtro (evita array di stringhe vuote).
    requested_skills = [s.strip() for s in body.skills if s and s.strip()]
    requested_categories = [c.strip() for c in body.categories if c and c.strip()]
    requested_subcategories = [sc.strip() for sc in body.subcategories if sc and sc.strip()]

    # min_rating e' il nuovo filtro basato sul rating (stelle).
    # Per retrocompatibilita', se non arriva min_rating utilizziamo min_years_experience come min_rating.
    min_rating = body.min_rating if body.min_rating is not None else body.min_years_experience
    only_available = body.only_available
    max_distance_km = body.max_distance_km

    # Valida range lat/lng di base.
    if not (-90 <= body.latitude <= 90) or not (-180 <= body.longitude <= 180):
        raise HTTPException(status_code=400, detail="Coordinate geografiche non valide.")

    haversine_expr = _haversine_distance_km(
        ProfessionalProfile.latitude,
        ProfessionalProfile.longitude,
        body.latitude,
        body.longitude,
    )

    # Condition per "match" skill row e match_count.
    has_skill_filters = bool(requested_skills or requested_categories or requested_subcategories)

    rating_condition = sa.true()
    if min_rating is not None:
        rating_condition = ProfessionalSkill.self_rating >= min_rating

    skill_filter_condition = sa.false()
    skill_or_parts = []
    if requested_skills:
        skill_or_parts.append(ProfessionalSkill.skill.in_(requested_skills))
    if requested_categories:
        skill_or_parts.append(ProfessionalSkill.category.in_(requested_categories))
    if requested_subcategories:
        skill_or_parts.append(ProfessionalSkill.subcategory.in_(requested_subcategories))
    if skill_or_parts:
        skill_filter_condition = or_(*skill_or_parts)

    if has_skill_filters:
        # match_count conta quante delle skill richieste (e rispettando min_rating se presente)
        # il professionista possiede.
        match_row_condition = rating_condition & skill_filter_condition
        require_match = True
    else:
        # Nessun filtro skill: non imponiamo match_count, ma il join ProfessionalSkill
        # garantisce comunque che il profilo abbia almeno una skill compilata.
        match_row_condition = sa.false()
        require_match = False

    match_count_expr = func.sum(case((match_row_condition, 1), else_=0))

    radius_km = func.coalesce(ProfessionalProfile.search_radius_km, 200)
    distance_where = haversine_expr <= radius_km
    if max_distance_km is not None:
        distance_where = distance_where & (haversine_expr <= max_distance_km)

    name_filter = sa.true()
    if body.name and body.name.strip():
        name_q = f"%{body.name.strip()}%"
        name_filter = User.full_name.ilike(name_q)

    stmt_group = (
        select(
            ProfessionalProfile.id,
            ProfessionalProfile.user_id,
            User.full_name,
            ProfessionalProfile.primary_profession,
            ProfessionalProfile.profile_slug,
            ProfessionalProfile.avatar_url,
            ProfessionalProfile.city,
            haversine_expr.label("distance_km"),
            ProfessionalProfile.search_radius_km,
            ProfessionalProfile.hourly_rate,
            ProfessionalProfile.is_available,
            ProfessionalProfile.availability_note,
            match_count_expr.label("skills_match_count"),
        )
        .join(User, User.id == ProfessionalProfile.user_id)
        .join(ProfessionalSkill, ProfessionalSkill.profile_id == ProfessionalProfile.id)
        .where(
            ProfessionalProfile.latitude.is_not(None),
            ProfessionalProfile.longitude.is_not(None),
            distance_where,
            name_filter,
        )
    )

    if only_available:
        stmt_group = stmt_group.where(ProfessionalProfile.is_available.is_(True))

    if require_match:
        stmt_group = stmt_group.having(match_count_expr > 0)

    stmt_group = (
        stmt_group
        .group_by(
            ProfessionalProfile.id,
            ProfessionalProfile.user_id,
            User.full_name,
            ProfessionalProfile.primary_profession,
            ProfessionalProfile.profile_slug,
            ProfessionalProfile.avatar_url,
            ProfessionalProfile.city,
            ProfessionalProfile.search_radius_km,
            ProfessionalProfile.hourly_rate,
            ProfessionalProfile.is_available,
            ProfessionalProfile.availability_note,
            haversine_expr,
        )
        .order_by(func.coalesce(match_count_expr, 0).desc(), haversine_expr.asc())
        .limit(body.page_size)
        .offset((body.page - 1) * body.page_size)
    )

    rows = (await db.execute(stmt_group)).all()

    # Total count: stesso filtro/geofence ma senza pagination.
    ids_stmt = (
        select(ProfessionalProfile.id)
        .join(User, User.id == ProfessionalProfile.user_id)
        .join(ProfessionalSkill, ProfessionalSkill.profile_id == ProfessionalProfile.id)
        .where(
            ProfessionalProfile.latitude.is_not(None),
            ProfessionalProfile.longitude.is_not(None),
            distance_where,
            name_filter,
        )
    )
    if only_available:
        ids_stmt = ids_stmt.where(ProfessionalProfile.is_available.is_(True))

    ids_stmt = ids_stmt.group_by(ProfessionalProfile.id)
    if require_match:
        ids_stmt = ids_stmt.having(match_count_expr > 0)

    sub = ids_stmt.subquery()
    count_stmt = select(func.count()).select_from(sub)
    total = (await db.execute(count_stmt)).scalar_one()

    # Recupera skills "matched" per i profili della pagina.
    profile_ids = [r[0] for r in rows]  # ProfessionalProfile.id
    skills_by_profile: dict[Any, list] = {}

    if profile_ids:
        skills_stmt = select(
            ProfessionalSkill.profile_id,
            ProfessionalSkill.category,
            ProfessionalSkill.subcategory,
            ProfessionalSkill.skill,
            ProfessionalSkill.skill_type,
            ProfessionalSkill.self_rating,
        ).where(ProfessionalSkill.profile_id.in_(profile_ids))

        if has_skill_filters:
            # Mostra solo le skills che contribuiscono al match.
            skills_stmt = skills_stmt.where(match_row_condition)

        skills_stmt = skills_stmt.order_by(ProfessionalSkill.self_rating.desc())

        skills_rows = (await db.execute(skills_stmt)).all()
        for sr in skills_rows:
            (
                profile_id,
                cat,
                subcat,
                skill,
                skill_type,
                self_rating,
            ) = sr
            skills_by_profile.setdefault(profile_id, []).append(
                {
                    "category": cat,
                    "subcategory": subcat,
                    "skill": skill,
                    "skill_type": skill_type,
                    "self_rating": self_rating,
                }
            )

    results: list[dict[str, Any]] = []
    for (
        profile_id,
        user_id,
        full_name,
        primary_profession,
        profile_slug,
        avatar_url,
        city,
        distance_km,
        search_radius_km,
        hourly_rate,
        is_available,
        availability_note,
        skills_match_count,
    ) in rows:
        matched_skills = skills_by_profile.get(profile_id, [])

        # Se non ci sono filtri skill, mostriamo comunque fino a 4 skills per card.
        if not has_skill_filters:
            matched_skills = matched_skills[:4]

        results.append(
            {
                "user_id": str(user_id),
                "full_name": full_name,
                "primary_profession": primary_profession,
                "profile_slug": profile_slug,
                "avatar_url": avatar_url,
                "city": city,
                "distance_km": float(distance_km),
                "search_radius_km": search_radius_km,
                "hourly_rate": hourly_rate,
                "is_available": bool(is_available),
                "availability_note": availability_note,
                "skills": matched_skills,
                "skills_match_count": int(skills_match_count or 0),
            }
        )

    return ProfessionalSearchResponse(total=total, page=body.page, results=results)


@router.get("/suggestions", response_model=list[SkillSuggestionItem])
async def search_suggestions(
    q: str = Query(default="", min_length=0),
):
    query = (q or "").strip().lower()
    if not query:
        return []

    seen: set[str] = set()
    out: list[SkillSuggestionItem] = []

    for category, subs in SKILLS_CATALOG.items():
        if query in category.lower():
            # ritorna tutte le skill della categoria (cap minimo)
            for subcategory, skills in subs.items():
                for skill in skills:
                    if skill.lower() in seen:
                        continue
                    seen.add(skill.lower())
                    out.append(SkillSuggestionItem(category=category, subcategory=subcategory, skill=skill))
                    if len(out) >= 10:
                        return out
        else:
            for subcategory, skills in subs.items():
                if query in subcategory.lower():
                    for skill in skills:
                        if skill.lower() in seen:
                            continue
                        seen.add(skill.lower())
                        out.append(
                            SkillSuggestionItem(category=category, subcategory=subcategory, skill=skill)
                        )
                        if len(out) >= 10:
                            return out
                else:
                    for skill in skills:
                        if query in skill.lower() and skill.lower() not in seen:
                            seen.add(skill.lower())
                            out.append(
                                SkillSuggestionItem(category=category, subcategory=subcategory, skill=skill)
                            )
                            if len(out) >= 10:
                                return out

    return out


@router.get("/filters")
async def get_filters():
    return SKILLS_CATALOG


@router.get("/geocode")
async def geocode(city: str = Query(...), country: str = Query(default="IT")):
    """Converte citta' in lat/lng per il chief (ricerca geografica)."""
    from app.services.geocoding_service import geocode_city

    coords = await geocode_city(city.strip(), country=country.strip())
    if not coords:
        raise HTTPException(status_code=404, detail="Città non trovata")
    return {"latitude": coords[0], "longitude": coords[1]}

