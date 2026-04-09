#!/usr/bin/env python3
"""
Inserisce eventi timeline di esempio e (opzionalmente) milestone per i progetti
che non hanno ancora righe in project_timeline_events.

Idempotente: i progetti con almeno un evento vengono saltati.

Esegui da backend/:
  python scripts/seed_timeline_demo.py
"""

from __future__ import annotations

import asyncio
import os
import sys
from datetime import datetime, timedelta, timezone
from decimal import Decimal

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import func, select
from app.database import async_session_maker
from app.models import (
    Project,
    ProjectDocument,
    ProjectMilestone,
    ProjectTimelineEvent,
    TeamMember,
    User,
)


def _as_aware_utc(dt: datetime | None) -> datetime:
    if dt is None:
        return datetime.now(timezone.utc)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _money(v: Decimal | None) -> float | None:
    if v is None:
        return None
    return float(v)


async def _seed_one_project(db, project: Project) -> bool:
    n_events = await db.scalar(
        select(func.count())
        .select_from(ProjectTimelineEvent)
        .where(ProjectTimelineEvent.project_id == project.id)
    )
    if n_events and n_events > 0:
        return False

    base = _as_aware_utc(project.created_at)
    lead = await db.get(User, project.lead_id)
    lead_name = lead.full_name if lead else "Chief"
    lead_id = project.lead_id

    rows: list[ProjectTimelineEvent] = []

    def add(
        delta: timedelta,
        event_type: str,
        title: str,
        actor_id,
        description: str | None = None,
        metadata: dict | None = None,
    ):
        rows.append(
            ProjectTimelineEvent(
                project_id=project.id,
                event_type=event_type,
                title=title[:200],
                description=description,
                actor_id=actor_id,
                event_metadata=metadata or {},
                created_at=base + delta,
            )
        )

    add(
        timedelta(0),
        "project_created",
        "Progetto creato",
        lead_id,
        None,
        {},
    )
    add(
        timedelta(hours=2),
        "project_updated",
        "Progetto modificato",
        lead_id,
        None,
        {},
    )
    add(
        timedelta(days=1),
        "payment_link_generated",
        "Link di pagamento generato",
        lead_id,
        None,
        {"amount": _money(project.total_amount)},
    )

    doc_row = await db.execute(
        select(ProjectDocument)
        .where(ProjectDocument.project_id == project.id)
        .order_by(ProjectDocument.created_at.asc())
        .limit(1)
    )
    doc = doc_row.scalar_one_or_none()
    fname = doc.filename if doc else "brief_cliente.pdf"
    cat = doc.file_category if doc else "altro"
    actor_doc = doc.uploaded_by if doc else lead_id
    add(
        timedelta(days=1, hours=3),
        "document_uploaded",
        f"{lead_name} ha caricato '{fname}'"[:200],
        actor_doc,
        None,
        {"filename": fname, "category": cat},
    )

    tm_row = await db.execute(
        select(TeamMember)
        .where(
            TeamMember.project_id == project.id,
            TeamMember.user_id.isnot(None),
        )
        .limit(1)
    )
    tm = tm_row.scalar_one_or_none()
    if tm and tm.user_id:
        member = await db.get(User, tm.user_id)
        mname = member.full_name if member else "Membro"
        pct = float(tm.percentage) if tm.percentage is not None else None
        add(
            timedelta(days=2),
            "member_accepted",
            f"{mname} ha accettato l'invito"[:200],
            tm.user_id,
            None,
            {
                "percentage": pct,
                "role": tm.role or "",
            },
        )

    for r in rows:
        db.add(r)

    n_ms = await db.scalar(
        select(func.count())
        .select_from(ProjectMilestone)
        .where(ProjectMilestone.project_id == project.id)
    )
    if not n_ms:
        d0 = base.date()
        ms1 = ProjectMilestone(
            project_id=project.id,
            created_by=lead_id,
            title="Consegna prima bozza",
            description="Wireframe e moodboard da presentare al cliente",
            due_date=d0 + timedelta(days=14),
            is_completed=False,
            position=0,
        )
        ms2 = ProjectMilestone(
            project_id=project.id,
            created_by=lead_id,
            title="Approvazione cliente",
            description="Feedback e firma sul deliverable finale",
            due_date=d0 + timedelta(days=30),
            is_completed=True,
            completed_at=base + timedelta(days=5),
            completed_by=lead_id,
            position=1,
        )
        db.add(ms1)
        db.add(ms2)

    return True


async def main() -> None:
    async with async_session_maker() as db:
        res = await db.execute(select(Project).order_by(Project.created_at.asc()))
        projects = res.scalars().all()
        seeded = 0
        skipped = 0
        for p in projects:
            if await _seed_one_project(db, p):
                seeded += 1
                print(f"  OK timeline demo: {p.id} — {p.title!r}")
            else:
                skipped += 1
        await db.commit()
    print(f"Fatto: {seeded} progett(i) popolati, {skipped} saltati (già con eventi).")


if __name__ == "__main__":
    asyncio.run(main())
