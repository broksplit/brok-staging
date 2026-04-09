"""Modello notifica in-app."""

import uuid

from sqlalchemy import Column, DateTime, ForeignKey, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from app.database import Base


class Notification(Base):
    """Notifica in-app per un utente."""

    __tablename__ = "notifications"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )
    type = Column(String(50), nullable=False)  # project_paid, added_to_team, project_cancelled, ecc.
    title = Column(String(255), nullable=False)
    body = Column(Text, nullable=True)
    link = Column(String(512), nullable=True)  # /projects/xxx
    related_project_id = Column(
        UUID(as_uuid=True),
        ForeignKey("projects.id"),
        nullable=True,
    )
    read_at = Column(DateTime(timezone=True), nullable=True)
    data = Column(JSONB, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="notifications")
    project = relationship("Project", foreign_keys=[related_project_id])
