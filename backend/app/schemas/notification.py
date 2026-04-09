"""Schemas notifiche."""

from uuid import UUID

from typing import Any

from pydantic import BaseModel


class NotificationResponse(BaseModel):
    """Notifica in risposta."""

    id: UUID
    type: str
    title: str
    body: str | None
    link: str | None
    related_project_id: UUID | None
    read_at: str | None
    created_at: str
    data: dict[str, Any] | None = None

    class Config:
        from_attributes = True
