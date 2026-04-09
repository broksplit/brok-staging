"""Router utenti (ricerca + Stripe onboarding)."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db
from app.models import ProfessionalProfile, ProfessionalSkill, User
from app.routers.dependencies import get_current_user
from app.schemas.auth import UserSearchProfessionalItem, UserSearchResponse, parse_skills

router = APIRouter()
settings = get_settings()


@router.get("/search", response_model=list[UserSearchProfessionalItem])
async def search_users(
    q: str = Query(default="", min_length=0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Ricerca leggera per nome, skill o città — per Team Builder (barra ricerca rapida).
    Massimo 10 risultati, ordinati per rilevanza (nome > skill > città).
    Restituisce solo utenti con profilo professionale.
    """
    q_clean = (q or "").strip()
    if not q_clean:
        return []

    like = f"%{q_clean}%"

    # Condizioni di match per rilevanza
    name_match = User.full_name.ilike(like)
    email_match = User.email.ilike(like)
    skill_match = ProfessionalSkill.skill.ilike(like)
    city_match = or_(
        ProfessionalProfile.city.ilike(like),
        User.location_city.ilike(like),
    )

    any_match = or_(name_match, email_match, skill_match, city_match)

    # Subquery: user_ids che corrispondono, con score di priorità (1 = migliore)
    # Priorità: 1 nome, 2 email, 3 skill, 4 città
    relevance = case(
        (name_match, 1),
        (email_match, 2),
        (skill_match, 3),
        (city_match, 4),
        else_=5,
    )

    best_relevance = func.min(relevance).label("best_relevance")

    subq = (
        select(
            ProfessionalProfile.user_id,
            best_relevance,
        )
        .join(User, User.id == ProfessionalProfile.user_id)
        .outerjoin(ProfessionalSkill, ProfessionalSkill.profile_id == ProfessionalProfile.id)
        .where(
            ProfessionalProfile.user_id != current_user.id,
            any_match,
        )
        .group_by(ProfessionalProfile.user_id)
        .order_by(best_relevance.asc())
        .limit(10)
    )

    subq = subq.subquery()

    # Query principale: profili degli user_ids trovati, nello stesso ordine
    stmt = (
        select(ProfessionalProfile, User)
        .join(User, User.id == ProfessionalProfile.user_id)
        .join(subq, subq.c.user_id == ProfessionalProfile.user_id)
        .order_by(subq.c.best_relevance.asc(), User.full_name.asc())
    )

    result = await db.execute(stmt)
    rows = result.all()

    profile_ids = [r[0].id for r in rows]
    skills_by_profile: dict = {}

    if profile_ids:
        skills_stmt = (
            select(
                ProfessionalSkill.profile_id,
                ProfessionalSkill.skill,
                ProfessionalSkill.self_rating,
                ProfessionalSkill.subcategory,
            )
            .where(ProfessionalSkill.profile_id.in_(profile_ids))
            .order_by(ProfessionalSkill.self_rating.desc())
        )
        skills_rows = (await db.execute(skills_stmt)).all()
        for sid, skill, rating, subcat in skills_rows:
            skills_by_profile.setdefault(sid, []).append((skill, rating, subcat))

    out: list[UserSearchProfessionalItem] = []
    seen_user_ids: set = set()

    for profile, user in rows:
        if str(user.id) in seen_user_ids:
            continue
        seen_user_ids.add(str(user.id))

        skills_data = skills_by_profile.get(profile.id, [])
        # Top 5 skill, deduplicate by skill name
        seen_skills: set = set()
        top_skills: list[str] = []
        top_ratings: list[int] = []
        profession: str | None = user.profession_type
        for sk, rt, subcat in skills_data:
            if sk not in seen_skills and len(top_skills) < 5:
                seen_skills.add(sk)
                top_skills.append(sk)
                top_ratings.append(int(rt))
            if profession is None and subcat:
                profession = subcat

        hourly = float(profile.hourly_rate) if profile.hourly_rate is not None else None

        out.append(
            UserSearchProfessionalItem(
                user_id=str(user.id),
                full_name=user.full_name,
                profile_slug=profile.profile_slug,
                avatar_url=profile.avatar_url,
                city=profile.city or user.location_city,
                top_skills=top_skills,
                top_skill_ratings=top_ratings,
                hourly_rate=hourly,
                is_available=bool(profile.is_available),
                profession=profession,
            )
        )

    return out


@router.get("/stripe-connect-link")
async def get_stripe_connect_link(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not settings.stripe_secret_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Stripe non configurato",
        )
    from app.services.stripe_service import create_connect_account_link, create_express_account

    frontend = (settings.frontend_url or "http://localhost:5173").rstrip("/")
    return_url = f"{frontend}/onboarding?stripe=return"
    refresh_url = f"{frontend}/onboarding?stripe=refresh"

    if not user.stripe_account_id:
        account = create_express_account()
        stmt = select(User).where(User.id == user.id)
        result = await db.execute(stmt)
        user_row = result.scalar_one()
        user_row.stripe_account_id = account["id"]
        user_row.stripe_account_status = "pending"
        await db.commit()
        await db.refresh(user_row)
        user = user_row

    url = create_connect_account_link(
        account_id=user.stripe_account_id,
        refresh_url=refresh_url,
        return_url=return_url,
    )
    return {"url": url}
