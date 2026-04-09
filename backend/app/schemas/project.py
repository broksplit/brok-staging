"""Schemas per progetti e team."""

from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, model_validator


class TeamMemberCreate(BaseModel):
    """Crea membro team."""

    user_id: UUID | None = None
    email: EmailStr | None = None
    percentage: Decimal = Field(..., ge=0, le=100)
    role: str | None = None

    @model_validator(mode="after")
    def validate_identity(self):
        if not self.user_id and not self.email:
            raise ValueError("Devi selezionare un utente registrato o indicare una email")
        return self


class TeamMemberUpdate(BaseModel):
    """Aggiorna membro team."""

    percentage: Decimal = Field(..., ge=0, le=100)
    role: str | None = None


class TeamMemberResponse(BaseModel):
    """Membro team in risposta."""

    id: UUID
    project_id: UUID
    user_id: UUID | None
    user_name: str | None = None
    invited_email: str | None
    percentage: Decimal
    amount: Decimal | None
    role: str | None
    status: str
    invitation_id: UUID | None = None
    membership_status: str = "active"

    class Config:
        from_attributes = True


class ProjectCreate(BaseModel):
    """Crea progetto."""

    title: str
    description: str | None = None
    total_amount: Decimal = Field(..., gt=0)
    client_name: str | None = None
    client_email: EmailStr | None = None
    is_express: bool = False

    @model_validator(mode="before")
    @classmethod
    def empty_str_to_none(cls, values: dict) -> dict:
        """Converte stringhe vuote in None per i campi opzionali."""
        for f in ("description", "client_name", "client_email"):
            if f in values and values[f] == "":
                values[f] = None
        return values


class ProjectUpdate(BaseModel):
    """Aggiorna progetto."""

    title: str | None = None
    description: str | None = None
    total_amount: Decimal | None = Field(None, gt=0)
    client_name: str | None = None
    client_email: EmailStr | None = None

    @model_validator(mode="before")
    @classmethod
    def empty_str_to_none(cls, values: dict) -> dict:
        for f in ("title", "description", "client_name", "client_email"):
            if f in values and values[f] == "":
                values[f] = None
        return values


class PositionSlotBrief(BaseModel):
    """Posizione progetto (macro + specifico; inviti multipli in competizione)."""

    id: UUID
    macro_category: str
    specific_role: str | None
    percentage: Decimal
    status: str
    sort_order: int


class PositionSlotCreate(BaseModel):
    macro_category: str = Field(..., min_length=1, max_length=100)
    specific_role: str | None = None
    percentage: Decimal = Field(..., gt=0, le=100)
    sort_order: int = 0


class ProjectInvitationBrief(BaseModel):
    """Invito team (solo capofila riceve il dettaglio completo in GET progetto)."""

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
    expires_at: str
    created_at: str
    responded_at: str | None = None
    position_slot_id: str | None = None


class ProjectResponse(BaseModel):
    """Progetto in risposta."""

    id: UUID
    title: str
    description: str | None
    lead_id: UUID
    total_amount: Decimal
    status: str
    payment_link: str | None
    client_name: str | None
    client_email: str | None
    created_at: str
    is_express: bool = False
    team_members: list[TeamMemberResponse] = []
    team_invitations: list[ProjectInvitationBrief] = []
    position_slots: list[PositionSlotBrief] = []

    class Config:
        from_attributes = True


class FeeBreakdown(BaseModel):
    """Dettaglio fee per importo."""

    gross_amount: Decimal
    brok_fee: Decimal
    stripe_fee: Decimal
    net_amount: Decimal


class MemberFeeBreakdown(BaseModel):
    """Fee breakdown per singolo membro."""

    member_id: UUID
    email: str | None
    role: str | None
    percentage: Decimal
    gross_amount: Decimal
    brok_fee: Decimal
    stripe_fee: Decimal
    net_amount: Decimal
