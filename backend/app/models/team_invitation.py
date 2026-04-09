"""Inviti team (proposta chief → collaboratore)."""

import uuid

from sqlalchemy import Column, DateTime, ForeignKey, Numeric, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class TeamInvitation(Base):
    __tablename__ = "team_invitations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = Column(UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    invited_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    chief_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)

    position_slot_id = Column(
        UUID(as_uuid=True),
        ForeignKey("project_position_slots.id", ondelete="SET NULL"),
        nullable=True,
    )

    proposed_percentage = Column(Numeric(5, 2), nullable=False)
    proposed_amount = Column(Numeric(12, 2), nullable=True)
    role = Column(String(100), nullable=True)
    message = Column(Text, nullable=True)

    status = Column(String(20), nullable=False, server_default="pending")
    counter_percentage = Column(Numeric(5, 2), nullable=True)
    response_message = Column(Text, nullable=True)
    responded_at = Column(DateTime(timezone=True), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    project = relationship("Project", back_populates="team_invitations")
    invited_user = relationship("User", foreign_keys=[invited_user_id], back_populates="invitations_received")
    chief = relationship("User", foreign_keys=[chief_id], back_populates="invitations_sent")
    position_slot = relationship(
        "ProjectPositionSlot",
        back_populates="invitations",
        foreign_keys=[position_slot_id],
    )
    accepted_members = relationship("TeamMember", back_populates="invitation")
