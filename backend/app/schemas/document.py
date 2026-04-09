"""Schemi API documenti progetto."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class DocumentUploaderOut(BaseModel):
    id: UUID
    full_name: str
    avatar_url: str | None = None


class ProjectDocumentOut(BaseModel):
    id: UUID
    filename: str
    display_name: str | None
    file_size: int
    mime_type: str
    file_category: str
    description: str | None
    uploaded_by: DocumentUploaderOut
    visible_to: str
    preview_available: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class ProjectDocumentPatch(BaseModel):
    display_name: str | None = Field(None, max_length=255)
    description: str | None = None
    file_category: (
        Literal["contratto", "brief", "consegna", "fattura", "immagine", "cad", "altro"] | None
    ) = None
    visible_to: Literal["team", "chief_only"] | None = None
