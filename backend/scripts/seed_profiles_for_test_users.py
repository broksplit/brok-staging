#!/usr/bin/env python3
"""
Aggiunge ProfessionalProfile + ProfessionalSkill agli utenti di test brøk.
Esegui da backend/: python scripts/seed_profiles_for_test_users.py
"""

import asyncio
import os
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.constants.skills import SKILLS_CATALOG
from app.database import async_session_maker
from app.models import ProfessionalProfile, ProfessionalSkill, User

# Coordinate città italiane (lat, lon)
CITY_COORDS: dict[str, tuple[float, float]] = {
    "Milano": (45.4642, 9.1900),
    "Roma": (41.9028, 12.4964),
    "Torino": (45.0703, 7.6869),
    "Firenze": (43.7696, 11.2558),
    "Bologna": (44.4949, 11.3426),
    "Napoli": (40.8518, 14.2681),
    "Padova": (45.4064, 11.8768),
    "Genova": (44.4056, 8.9463),
    "Palermo": (38.1157, 13.3615),
    "Bari": (41.1171, 16.8719),
    "Verona": (45.4384, 10.9916),
    "Brescia": (45.5416, 10.2118),
    "Catania": (37.5079, 15.0830),
    "Modena": (44.6471, 10.9252),
    "Pisa": (43.7228, 10.4017),
}

# professione -> (category, subcategory, skill) da SKILLS_CATALOG
PROFESSION_TO_SKILL: dict[str, tuple[str, str, str]] = {
    "Sviluppatore": ("Tech & Digital", "Sviluppo Web", "React"),
    "Graphic Designer": ("Creativi & Media", "Grafica & Illustrazione", "Logo Design"),
    "Copywriter": ("Creativi & Media", "Scrittura & Contenuti", "Copywriting"),
    "Project Manager": ("Consulenza & Business", "Management & Strategy", "Project Management"),
    "Frontend Developer": ("Tech & Digital", "Sviluppo Web", "React"),
    "UX Designer": ("Tech & Digital", "Design & UX", "UI Design"),
    "Backend Developer": ("Tech & Digital", "Backend & DevOps", "PostgreSQL"),
    "SEO Specialist": ("Tech & Digital", "Digital Marketing", "SEO"),
    "Fotografo": ("Creativi & Media", "Fotografia", "Fotografia Commerciale/Prodotto"),
    "Social Media Manager": ("Tech & Digital", "Digital Marketing", "Social Media Management"),
    "Videomaker": ("Creativi & Media", "Video & Motion", "Riprese Video"),
    "Illustratrice": ("Creativi & Media", "Grafica & Illustrazione", "Illustrazione Digitale"),
    "Web Developer": ("Tech & Digital", "Sviluppo Web", "JavaScript"),
    "Content Creator": ("Creativi & Media", "Scrittura & Contenuti", "Content Writing"),
    "Consulente digitale": ("Consulenza & Business", "Marketing & Comunicazione", "Marketing Strategy"),
}


def _slug_from_name(name: str) -> str:
    return name.lower().replace(" ", "-").replace("'", "")


async def main():
    async with async_session_maker() as db:
        result = await db.execute(
            select(User)
            .where(User.email.like("%@brok-test.local"))
            .options(selectinload(User.professional_profile))
        )
        all_test_users = result.scalars().unique().all()
        users_without_profile = [u for u in all_test_users if u.professional_profile is None]

        if not users_without_profile:
            print("Tutti gli utenti di test hanno già un profilo.")
            return

        for user in users_without_profile:
            profession = user.profession_type or "Sviluppatore"
            city = user.location_city or "Milano"
            coords = CITY_COORDS.get(city, (45.4642, 9.1900))
            lat, lon = coords

            skill_triple = PROFESSION_TO_SKILL.get(profession, ("Tech & Digital", "Sviluppo Web", "React"))
            cat, subcat, skill_name = skill_triple

            slug = _slug_from_name(user.full_name)
            existing_slug = await db.execute(
                select(ProfessionalProfile).where(ProfessionalProfile.profile_slug == slug)
            )
            if existing_slug.scalar_one_or_none():
                slug = f"{slug}-{str(user.id)[:8]}"

            profile = ProfessionalProfile(
                user_id=user.id,
                city=city,
                latitude=lat,
                longitude=lon,
                primary_profession=profession,
                profile_slug=slug,
                hourly_rate=65,
                is_available=True,
                search_radius_km=100,
                country="IT",
            )
            db.add(profile)
            await db.flush()

            skill = ProfessionalSkill(
                profile_id=profile.id,
                category=cat,
                subcategory=subcat,
                skill=skill_name,
                skill_type="competenza_tecnica",
                self_rating=4,
            )
            db.add(skill)

            subs = SKILLS_CATALOG.get(cat, {})
            skill_list = subs.get(subcat, [])
            added = {skill_name}
            for s in skill_list[:2]:
                if s not in added:
                    db.add(
                        ProfessionalSkill(
                            profile_id=profile.id,
                            category=cat,
                            subcategory=subcat,
                            skill=s,
                            skill_type="competenza_tecnica",
                            self_rating=3,
                        )
                    )
                    added.add(s)

            print(f"  Profilo creato: {user.full_name} ({user.email}) - {city}")

        await db.commit()
    print(f"\nCreati {len(users_without_profile)} profili.")


if __name__ == "__main__":
    asyncio.run(main())
