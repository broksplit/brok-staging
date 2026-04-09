"""Schema inviti team."""

from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field, model_validator


class CreateInvitationRequest(BaseModel):
    invited_user_id: UUID
    proposed_percentage: Decimal | None = Field(
        default=None,
        ge=Decimal("0"),
        le=Decimal("100"),
    )
    """Importo lordo sul totale progetto (alternativa alla percentuale; personalizzabile per candidato)."""
    proposed_gross_amount: Decimal | None = Field(default=None, gt=Decimal("0"))
    role: str | None = None
    message: str | None = None
    position_slot_id: UUID | None = None
    offer_valid_days: int = Field(
        default=7,
        ge=1,
        le=90,
        description="Giorni entro cui il professionista può accettare l'offerta",
    )

    @model_validator(mode="after")
    def require_pct_or_gross(self):
        has_pct = self.proposed_percentage is not None
        has_gross = self.proposed_gross_amount is not None
        if not has_pct and not has_gross:
            raise ValueError("Indica proposed_percentage oppure proposed_gross_amount")
        if has_pct and has_gross:
            raise ValueError("Specifica solo uno tra percentuale e importo lordo")
        return self


class DeclineInvitationRequest(BaseModel):
    message: str | None = None


class CounterInvitationRequest(BaseModel):
    counter_percentage: Decimal = Field(..., ge=Decimal("0"), le=Decimal("100"))
    response_message: str | None = None


class InvitationProjectSummary(BaseModel):
    id: UUID
    title: str
    description: str | None
    total_amount: Decimal
    chief_name: str
    chief_avatar: str | None = None
    required_skills: list[str] = []


class ReceivedInvitationItem(BaseModel):
    id: UUID
    project: InvitationProjectSummary
    proposed_percentage: Decimal
    proposed_amount: Decimal | None
    net_amount: Decimal | None
    role: str | None
    message: str | None
    status: str
    expires_at: datetime
    created_at: datetime


class ProjectInvitationItem(BaseModel):
    id: UUID
    invited_user_id: UUID
    invited_user_name: str
    invited_user_avatar: str | None = None
    proposed_percentage: Decimal
    proposed_amount: Decimal | None
    role: str | None
    message: str | None
    status: str
    counter_percentage: Decimal | None = None
    response_message: str | None = None
    expires_at: datetime
    created_at: datetime
    responded_at: datetime | None = None


class TeamInvitationCreateResponse(BaseModel):
    id: UUID
    project_id: UUID
    invited_user_id: UUID
    proposed_percentage: Decimal
    proposed_amount: Decimal | None
    role: str | None
    message: str | None
    status: str
    expires_at: datetime
    created_at: datetime
    position_slot_id: UUID | None = None
