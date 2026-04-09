"""Registrazione eventi automatici nella timeline."""

from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ProjectTimelineEvent


async def log_event(
    db: AsyncSession,
    project_id: UUID,
    event_type: str,
    title: str,
    actor_id: UUID | None = None,
    description: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> ProjectTimelineEvent:
    """Aggiunge un evento; flush lasciato al chiamante o eseguito qui per avere id."""
    ev = ProjectTimelineEvent(
        project_id=project_id,
        event_type=event_type,
        title=title[:200],
        description=description,
        actor_id=actor_id,
        event_metadata=metadata or {},
    )
    db.add(ev)
    await db.flush()
    return ev


async def emit_timeline_event(
    db: AsyncSession,
    project_id: UUID,
    event_type: str,
    title: str,
    body: str | None = None,
    actor_user_id: UUID | None = None,
    payload: dict[str, Any] | None = None,
) -> ProjectTimelineEvent:
    """Compatibilità con vecchia firma (body → description, actor_user_id → actor_id)."""
    return await log_event(
        db,
        project_id,
        event_type,
        title,
        actor_id=actor_user_id,
        description=body,
        metadata=payload,
    )
