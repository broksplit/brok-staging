#!/usr/bin/env python3
"""
Script per creare ~15 utenti di test per brøk.
Esegui da backend/: python scripts/seed_test_users.py
Genera test_users_credentials.txt con email e password.
"""

import asyncio
import os
import sys

# Assicura che app sia importabile
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import select

from app.database import async_session_maker
from app.models import User
from app.utils.auth import get_password_hash


TEST_USERS = [
    ("Marco Rossi", "Sviluppatore", "Milano"),
    ("Laura Bianchi", "Graphic Designer", "Roma"),
    ("Andrea Verdi", "Copywriter", "Torino"),
    ("Giulia Ferrari", "Project Manager", "Firenze"),
    ("Luca Colombo", "Frontend Developer", "Bologna"),
    ("Chiara Romano", "UX Designer", "Napoli"),
    ("Francesco Galli", "Backend Developer", "Padova"),
    ("Elena Conti", "SEO Specialist", "Genova"),
    ("Matteo Marino", "Fotografo", "Palermo"),
    ("Sara Greco", "Social Media Manager", "Bari"),
    ("Alessandro Costa", "Videomaker", "Verona"),
    ("Valentina Fontana", "Illustratrice", "Brescia"),
    ("Simone Barbieri", "Web Developer", "Catania"),
    ("Federica Rizzo", "Content Creator", "Modena"),
    ("Davide Ferrara", "Consulente digitale", "Pisa"),
]

PASSWORD = "Test123!"
EMAIL_DOMAIN = "brok-test.local"


async def main():
    created = []
    async with async_session_maker() as db:
        for i, (name, profession, city) in enumerate(TEST_USERS, start=1):
            email = f"test{i}@{EMAIL_DOMAIN}"
            existing = await db.execute(select(User).where(User.email == email))
            if existing.scalar_one_or_none():
                print(f"  Skip {email} (già esiste)")
                continue
            user = User(
                email=email,
                password_hash=get_password_hash(PASSWORD),
                full_name=name,
                profession_type=profession,
                skills="",
                location_city=city,
                location_region=None,
                location_country="IT",
                is_forfettario=True,
            )
            db.add(user)
            await db.flush()
            created.append((email, name, profession, city))
            print(f"  Creato: {email} - {name}")
        await db.commit()

    # Scrivi file credenziali
    out_path = os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
        "..",
        "test_users_credentials.txt",
    )
    out_path = os.path.normpath(out_path)
    with open(out_path, "w", encoding="utf-8") as f:
        f.write("# brøk — Utenti di test\n")
        f.write("# Password unica per tutti: Test123!\n")
        f.write("#\n")
        f.write("# Formato: email | password | nome | professione | città\n")
        f.write("#" + "=" * 70 + "\n\n")
        for email, name, profession, city in created:
            f.write(f"{email}\n")
            f.write(f"  Password: {PASSWORD}\n")
            f.write(f"  Nome: {name}\n")
            f.write(f"  Professione: {profession}\n")
            f.write(f"  Città: {city}\n\n")
        f.write("\n# Tabella rapida (copy-paste)\n")
        f.write("#" + "-" * 50 + "\n")
        f.write("EMAIL                    | PASSWORD\n")
        f.write("-" * 50 + "\n")
        for email, name, _, _ in created:
            f.write(f"{email:<25} | {PASSWORD}\n")

    print(f"\nCreati {len(created)} utenti.")
    print(f"Credenziali salvate in: {out_path}")
    print(f"\nPassword per tutti: {PASSWORD}")


if __name__ == "__main__":
    asyncio.run(main())
