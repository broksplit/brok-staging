"""Schemi API timeline unificata (eventi + milestone)."""

from datetime import date, datetime
from typing import Annotated, Any, Literal, Union
from uuid import UUID

from pydantic import BaseModel, Field


class TimelineActorOut(BaseModel):
    id: UUID
    full_name: str
    avatar_url: str | None = None


class TimelineEventEntry(BaseModel):
    """Voce singola: evento automatico."""

    entry_type: Literal["event"] = "event"
    id: UUID
    event_type: str
    title: str
    description: str | None = None
    actor: TimelineActorOut | None = None
    metadata: dict[str, Any] | None = None
    created_at: datetime


class TimelineMilestoneEntry(BaseModel):
    """Voce singola: milestone manuale."""

    entry_type: Literal["milestone"] = "milestone"
    id: UUID
    title: str
    description: str | None = None
    due_date: date | None = None
    is_completed: bool
    completed_at: datetime | None = None
    completed_by: TimelineActorOut | None = None
    created_by: TimelineActorOut | None = None
    created_at: datetime


TimelineEntryOut = Annotated[
    Union[TimelineEventEntry, TimelineMilestoneEntry],
    Field(discriminator="entry_type"),
]


class MilestoneCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str | None = Field(None, max_length=8000)
    due_date: date | None = None


class MilestonePatch(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=200)
    description: str | None = Field(None, max_length=8000)
    due_date: date | None = None
