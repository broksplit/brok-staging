"""Posizione aperta nel progetto (macro categoria + ruolo specifico)."""

import uuid

from sqlalchemy import Column, DateTime, ForeignKey, Integer, Numeric, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class ProjectPositionSlot(Base):
    """Quota riservata a una figura; più inviti possono competere; il primo che chiude vince."""

    __tablename__ = "project_position_slots"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = Column(UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    macro_category = Column(String(100), nullable=False)
    specific_role = Column(Text, nullable=True)
    percentage = Column(Numeric(5, 2), nullable=False)
    status = Column(String(20), nullable=False, server_default="open")
    sort_order = Column(Integer, nullable=False, server_default="0")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    project = relationship("Project", back_populates="position_slots")
    invitations = relationship(
        "TeamInvitation",
        back_populates="position_slot",
        foreign_keys="TeamInvitation.position_slot_id",
    )
