"""Timeline unificata (eventi automatici + milestone) e CRUD milestone."""

from datetime import datetime, timezone
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models import Project, ProjectMilestone, ProjectTimelineEvent, TeamMember, User
from app.routers.dependencies import get_current_user
from app.schemas.timeline import (
    MilestoneCreate,
    MilestonePatch,
    TimelineActorOut,
    TimelineEntryOut,
    TimelineEventEntry,
    TimelineMilestoneEntry,
)
from app.services.timeline_service import log_event

router = APIRouter()

TIMELINE_LIMIT = 400


def _avatar_url(u: User | None) -> str | None:
    if not u or not u.professional_profile:
        return None
    return u.professional_profile.avatar_url


def _actor_out(u: User | None) -> TimelineActorOut | None:
    if not u:
        return None
    return TimelineActorOut(
        id=u.id,
        full_name=u.full_name,
        avatar_url=_avatar_url(u),
    )


async def _project_access(
    db: AsyncSession,
    project_id: UUID,
    user: User,
) -> tuple[Project, Literal["chief", "member"]]:
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id == user.id:
        return project, "chief"
    m_result = await db.execute(
        select(TeamMember).where(
            TeamMember.project_id == project_id,
            TeamMember.user_id == user.id,
            TeamMember.membership_status == "active",
        ),
    )
    member = m_result.scalar_one_or_none()
    if member:
        return project, "member"
    raise HTTPException(status_code=403, detail="Accesso negato")


def _event_sort_key(ev: ProjectTimelineEvent) -> datetime:
    t = ev.created_at
    if t.tzinfo is None:
        return t.replace(tzinfo=timezone.utc)
    return t


def _milestone_sort_key(m: ProjectMilestone) -> datetime:
    if m.due_date:
        return datetime.combine(m.due_date, datetime.min.time(), tzinfo=timezone.utc)
    t = m.created_at
    if t.tzinfo is None:
        return t.replace(tzinfo=timezone.utc)
    return t


def _event_to_entry(ev: ProjectTimelineEvent) -> TimelineEventEntry:
    return TimelineEventEntry(
        id=ev.id,
        event_type=ev.event_type,
        title=ev.title,
        description=ev.description,
        actor=_actor_out(ev.actor),
        metadata=ev.event_metadata,
        created_at=ev.created_at,
    )


def _milestone_to_entry(m: ProjectMilestone) -> TimelineMilestoneEntry:
    return TimelineMilestoneEntry(
        id=m.id,
        title=m.title,
        description=m.description,
        due_date=m.due_date,
        is_completed=m.is_completed,
        completed_at=m.completed_at,
        completed_by=_actor_out(m.completer),
        created_by=_actor_out(m.author),
        created_at=m.created_at,
    )


@router.get("/{project_id}/timeline", response_model=list[TimelineEntryOut])
async def get_unified_timeline(
    project_id: UUID,
    filter: Literal["all", "events", "milestones"] = Query("all"),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    await _project_access(db, project_id, user)

    include_events = filter in ("all", "events")
    include_milestones = filter in ("all", "milestones")

    events: list[ProjectTimelineEvent] = []
    milestones: list[ProjectMilestone] = []

    if include_events:
        ev_result = await db.execute(
            select(ProjectTimelineEvent)
            .options(
                selectinload(ProjectTimelineEvent.actor).selectinload(User.professional_profile),
            )
            .where(ProjectTimelineEvent.project_id == project_id)
            .order_by(ProjectTimelineEvent.created_at.desc())
            .limit(TIMELINE_LIMIT),
        )
        events = list(ev_result.scalars().all())

    if include_milestones:
        ms_result = await db.execute(
            select(ProjectMilestone)
            .options(
                selectinload(ProjectMilestone.author).selectinload(User.professional_profile),
                selectinload(ProjectMilestone.completer).selectinload(User.professional_profile),
            )
            .where(ProjectMilestone.project_id == project_id),
        )
        milestones = list(ms_result.scalars().all())

    combined: list[tuple[datetime, TimelineEventEntry | TimelineMilestoneEntry]] = []
    for ev in events:
        combined.append((_event_sort_key(ev), _event_to_entry(ev)))
    for m in milestones:
        combined.append((_milestone_sort_key(m), _milestone_to_entry(m)))

    combined.sort(key=lambda x: x[0])
    return [x[1] for x in combined]


def _can_edit_milestone(project: Project, user: User, ms: ProjectMilestone) -> bool:
    if project.lead_id == user.id:
        return True
    if ms.created_by == user.id:
        return True
    return False


async def _get_milestone(
    db: AsyncSession, project_id: UUID, milestone_id: UUID
) -> ProjectMilestone | None:
    r = await db.execute(
        select(ProjectMilestone)
        .options(
            selectinload(ProjectMilestone.author).selectinload(User.professional_profile),
            selectinload(ProjectMilestone.completer).selectinload(User.professional_profile),
        )
        .where(
            ProjectMilestone.id == milestone_id,
            ProjectMilestone.project_id == project_id,
        ),
    )
    return r.scalar_one_or_none()


@router.post("/{project_id}/milestones", response_model=TimelineMilestoneEntry)
async def create_milestone(
    project_id: UUID,
    body: MilestoneCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    project, role = await _project_access(db, project_id, user)
    if role != "chief":
        raise HTTPException(status_code=403, detail="Solo il capofila può creare milestone")

    ms = ProjectMilestone(
        project_id=project_id,
        created_by=user.id,
        title=body.title.strip(),
        description=body.description.strip() if body.description else None,
        due_date=body.due_date,
    )
    db.add(ms)
    await db.flush()
    await log_event(
        db,
        project_id,
        "milestone_added",
        f"Milestone: {ms.title}",
        actor_id=user.id,
        description=ms.description,
        metadata={"milestone_id": str(ms.id)},
    )
    full = await _get_milestone(db, project_id, ms.id)
    assert full is not None
    return _milestone_to_entry(full)


@router.patch("/{project_id}/milestones/{milestone_id}", response_model=TimelineMilestoneEntry)
async def patch_milestone(
    project_id: UUID,
    milestone_id: UUID,
    body: MilestonePatch,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    project, _ = await _project_access(db, project_id, user)
    ms = await _get_milestone(db, project_id, milestone_id)
    if not ms:
        raise HTTPException(status_code=404, detail="Milestone non trovata")
    if not _can_edit_milestone(project, user, ms):
        raise HTTPException(status_code=403, detail="Non autorizzato")

    if body.title is not None:
        ms.title = body.title.strip()
    if body.description is not None:
        ms.description = body.description.strip() or None
    if body.due_date is not None:
        ms.due_date = body.due_date

    await log_event(
        db,
        project_id,
        "milestone_edited",
        f"Milestone aggiornata: {ms.title}",
        actor_id=user.id,
        metadata={"milestone_id": str(ms.id)},
    )
    full = await _get_milestone(db, project_id, milestone_id)
    assert full is not None
    return _milestone_to_entry(full)


@router.post("/{project_id}/milestones/{milestone_id}/complete", response_model=TimelineMilestoneEntry)
async def complete_milestone(
    project_id: UUID,
    milestone_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    project, _ = await _project_access(db, project_id, user)
    ms = await _get_milestone(db, project_id, milestone_id)
    if not ms:
        raise HTTPException(status_code=404, detail="Milestone non trovata")
    if not _can_edit_milestone(project, user, ms):
        raise HTTPException(status_code=403, detail="Non autorizzato")

    now = datetime.now(timezone.utc)
    ms.is_completed = True
    ms.completed_at = now
    ms.completed_by = user.id

    await log_event(
        db,
        project_id,
        "milestone_completed",
        f"Milestone completata: {ms.title}",
        actor_id=user.id,
        metadata={"milestone_id": str(ms.id)},
    )
    full = await _get_milestone(db, project_id, milestone_id)
    assert full is not None
    return _milestone_to_entry(full)


@router.post("/{project_id}/milestones/{milestone_id}/reopen", response_model=TimelineMilestoneEntry)
async def reopen_milestone(
    project_id: UUID,
    milestone_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    project, _ = await _project_access(db, project_id, user)
    ms = await _get_milestone(db, project_id, milestone_id)
    if not ms:
        raise HTTPException(status_code=404, detail="Milestone non trovata")
    if not _can_edit_milestone(project, user, ms):
        raise HTTPException(status_code=403, detail="Non autorizzato")

    ms.is_completed = False
    ms.completed_at = None
    ms.completed_by = None

    await log_event(
        db,
        project_id,
        "milestone_edited",
        f"Milestone riaperta: {ms.title}",
        actor_id=user.id,
        metadata={"milestone_id": str(ms.id), "reopened": True},
    )
    full = await _get_milestone(db, project_id, milestone_id)
    assert full is not None
    return _milestone_to_entry(full)


@router.delete("/{project_id}/milestones/{milestone_id}")
async def delete_milestone(
    project_id: UUID,
    milestone_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    project, _ = await _project_access(db, project_id, user)
    ms = await _get_milestone(db, project_id, milestone_id)
    if not ms:
        raise HTTPException(status_code=404, detail="Milestone non trovata")
    if not _can_edit_milestone(project, user, ms):
        raise HTTPException(status_code=403, detail="Non autorizzato")

    title = ms.title
    await log_event(
        db,
        project_id,
        "milestone_edited",
        f"Milestone eliminata: {title}",
        actor_id=user.id,
        metadata={"deleted_milestone_title": title},
    )
    await db.delete(ms)
    return {"message": "Milestone eliminata"}
