"""Modello TeamMember."""

import uuid

from sqlalchemy import Column, DateTime, ForeignKey, Numeric, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class TeamMember(Base):
    """Membro del team in un progetto."""

    __tablename__ = "team_members"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = Column(UUID(as_uuid=True), ForeignKey("projects.id"), nullable=False)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=True,  # nullable se invitato ma non ancora registrato
    )
    percentage = Column(Numeric(5, 2), nullable=False)
    amount = Column(Numeric(12, 2), nullable=True)
    role = Column(String(100), nullable=True)
    status = Column(String(50), default="pending", nullable=False)
    stripe_transfer_id = Column(String(255), nullable=True)
    invited_email = Column(String(255), nullable=True)
    invitation_id = Column(
        UUID(as_uuid=True),
        ForeignKey("team_invitations.id", ondelete="SET NULL"),
        nullable=True,
    )
    membership_status = Column(String(20), nullable=False, server_default="active")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relazioni
    project = relationship("Project", back_populates="team_members")
    user = relationship("User", back_populates="team_memberships")
    invitation = relationship("TeamInvitation", back_populates="accepted_members")
