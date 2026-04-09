"""Modello User."""

import uuid

from sqlalchemy import Boolean, Column, DateTime, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class User(Base):
    """Utente / professionista."""

    __tablename__ = "users"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=False)

    profession_type = Column(String(100), nullable=True)
    skills = Column(Text, nullable=True)
    location_city = Column(String(120), nullable=True)
    location_region = Column(String(120), nullable=True)
    location_country = Column(String(120), nullable=True)

    stripe_account_id = Column(String(255), nullable=True)
    stripe_account_status = Column(String(50), default="pending", nullable=False)
    vat_number = Column(String(50), nullable=True)
    is_forfettario = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    projects_as_lead = relationship("Project", back_populates="lead", foreign_keys="Project.lead_id")
    team_memberships = relationship("TeamMember", back_populates="user")
    professional_profile = relationship(
        "ProfessionalProfile",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    notifications = relationship(
        "Notification",
        back_populates="user",
        cascade="all, delete-orphan",
    )
    invitations_sent = relationship(
        "TeamInvitation",
        foreign_keys="TeamInvitation.chief_id",
        back_populates="chief",
    )
    invitations_received = relationship(
        "TeamInvitation",
        foreign_keys="TeamInvitation.invited_user_id",
        back_populates="invited_user",
    )
    uploaded_documents = relationship(
        "ProjectDocument",
        back_populates="uploader",
    )
    timeline_events_authored = relationship(
        "ProjectTimelineEvent",
        back_populates="actor",
        foreign_keys="ProjectTimelineEvent.actor_id",
    )
    milestones_created = relationship(
        "ProjectMilestone",
        back_populates="author",
        foreign_keys="ProjectMilestone.created_by",
    )
