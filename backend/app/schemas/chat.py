"""Schemi per chat."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class MessageCreate(BaseModel):
    recipient_id: UUID
    content: str = Field(..., min_length=1, max_length=2000)
    project_id: UUID | None = None


class MessageResponse(BaseModel):
    id: UUID
    sender_id: UUID
    recipient_id: UUID
    content: str
    project_id: UUID | None
    created_at: datetime
    read_at: datetime | None

    class Config:
        from_attributes = True


class ConversationSummary(BaseModel):
    other_user_id: UUID
    other_user_name: str
    last_message: str | None
    last_message_at: datetime | None
    unread_count: int = 0
