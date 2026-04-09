"""Modello Project."""

import uuid
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Numeric, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class Project(Base):
    """Progetto con split pagamenti."""

    __tablename__ = "projects"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    lead_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    total_amount = Column(Numeric(12, 2), nullable=False)
    status = Column(String(50), default="draft", nullable=False)
    is_express = Column(Boolean, default=False, server_default="false", nullable=False)
    stripe_payment_intent_id = Column(String(255), nullable=True)
    stripe_checkout_session_id = Column(String(255), nullable=True)
    payment_link = Column(String(512), nullable=True)
    client_name = Column(String(255), nullable=True)
    client_email = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    # Relazioni
    lead = relationship("User", back_populates="projects_as_lead", foreign_keys=[lead_id])
    team_members = relationship(
        "TeamMember",
        back_populates="project",
        cascade="all, delete-orphan",
    )
    payments = relationship("Payment", back_populates="project", cascade="all, delete-orphan")
    messages = relationship("Message", back_populates="project", foreign_keys="Message.project_id")
    team_invitations = relationship(
        "TeamInvitation",
        back_populates="project",
        cascade="all, delete-orphan",
    )
    documents = relationship(
        "ProjectDocument",
        back_populates="project",
        cascade="all, delete-orphan",
    )
    timeline_events = relationship(
        "ProjectTimelineEvent",
        back_populates="project",
        cascade="all, delete-orphan",
    )
    milestones = relationship(
        "ProjectMilestone",
        back_populates="project",
        cascade="all, delete-orphan",
    )
    position_slots = relationship(
        "ProjectPositionSlot",
        back_populates="project",
        cascade="all, delete-orphan",
    )
