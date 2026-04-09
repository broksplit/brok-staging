"""Logica inviti team: scadenze, quote, invalidazione link."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Project, ProjectPositionSlot, TeamInvitation, TeamMember, User
from app.services.notification_service import notify_user
from app.services.payment_service import calculate_member_breakdown


async def expire_stale_invitations(db: AsyncSession) -> int:
    """Imposta expired sugli inviti pending scaduti; notifica il chief e restituisce quota."""
    now = datetime.now(timezone.utc)
    result = await db.execute(
        select(TeamInvitation)
        .where(
            TeamInvitation.status == "pending",
            TeamInvitation.expires_at < now,
        )
        .options(selectinload(TeamInvitation.project))
    )
    rows = result.scalars().all()
    count = 0
    for inv in rows:
        inv.status = "expired"
        inv.responded_at = now
        await return_quota_to_chief(db, inv)
        title = inv.project.title if inv.project else "Progetto"
        await notify_user(
            db,
            inv.chief_id,
            "invitation_expired",
            f"Invito scaduto: {title}",
            "Un invito a collaborare è scaduto senza risposta.",
            f"/projects/{inv.project_id}",
            inv.project_id,
            data={"invitation_id": str(inv.id)},
        )
        count += 1
    if count:
        await db.flush()
    return count


def _effective_quota_for_return(inv: TeamInvitation) -> Decimal:
    """Quota da restituire al capofila (invito pending o controproposta ancora in sospeso)."""
    if inv.status == "countered" and inv.counter_percentage is not None:
        return Decimal(str(inv.counter_percentage))
    return Decimal(str(inv.proposed_percentage))


async def return_quota_to_chief(db: AsyncSession, inv: TeamInvitation) -> None:
    """Restituisce la quota al capofila (rifiuto o scadenza)."""
    if inv.position_slot_id is not None:
        return
    chief = await get_chief_team_member(db, inv.project_id, inv.chief_id)
    if chief:
        chief.percentage = Decimal(str(chief.percentage)) + _effective_quota_for_return(inv)


async def get_chief_team_member(
    db: AsyncSession, project_id: UUID, lead_id: UUID
) -> TeamMember | None:
    r = await db.execute(
        select(TeamMember).where(
            TeamMember.project_id == project_id,
            TeamMember.user_id == lead_id,
        )
    )
    return r.scalar_one_or_none()


def _effective_invite_percentage(inv: TeamInvitation) -> Decimal:
    if inv.status == "countered" and inv.counter_percentage is not None:
        return Decimal(str(inv.counter_percentage))
    return Decimal(str(inv.proposed_percentage))


async def sum_allocated_percentages(
    db: AsyncSession,
    project_id: UUID,
    lead_id: UUID,
    exclude_invitation_id: UUID | None = None,
) -> Decimal:
    """Somma quote allocate: membri + posizioni aperte + inviti legacy (senza slot)."""
    r = await db.execute(
        select(TeamMember).where(
            TeamMember.project_id == project_id,
            TeamMember.membership_status == "active",
        )
    )
    members = r.scalars().all()
    total = Decimal("0")
    for m in members:
        total += Decimal(str(m.percentage))

    r_slots = await db.execute(
        select(ProjectPositionSlot).where(
            ProjectPositionSlot.project_id == project_id,
            ProjectPositionSlot.status == "open",
        )
    )
    for slot in r_slots.scalars().all():
        total += Decimal(str(slot.percentage))

    r2 = await db.execute(
        select(TeamInvitation).where(
            TeamInvitation.project_id == project_id,
            TeamInvitation.status.in_(("pending", "countered")),
            TeamInvitation.position_slot_id.is_(None),
        )
    )
    for inv in r2.scalars().all():
        if exclude_invitation_id and inv.id == exclude_invitation_id:
            continue
        total += _effective_invite_percentage(inv)
    return total


async def fill_position_slot(db: AsyncSession, slot_id: UUID) -> None:
    row = await db.execute(select(ProjectPositionSlot).where(ProjectPositionSlot.id == slot_id))
    slot = row.scalar_one_or_none()
    if slot and slot.status == "open":
        slot.status = "filled"


async def decline_sibling_slot_invitations(
    db: AsyncSession,
    slot_id: UUID,
    keep_invitation_id: UUID,
    *,
    now: datetime,
) -> list[TeamInvitation]:
    """Rifiuta gli altri inviti sulla stessa posizione (gara al primo)."""
    r = await db.execute(
        select(TeamInvitation).where(
            TeamInvitation.position_slot_id == slot_id,
            TeamInvitation.id != keep_invitation_id,
            TeamInvitation.status.in_(("pending", "countered")),
        )
    )
    out: list[TeamInvitation] = []
    for inv in r.scalars().all():
        inv.status = "declined"
        inv.responded_at = now
        inv.response_message = "Posizione coperta da un altro professionista."
        out.append(inv)
    if out:
        await db.flush()
    return out


async def invalidate_project_payment_if_generated(db: AsyncSession, project: Project) -> None:
    if project.payment_link or project.status == "active":
        project.payment_link = None
        project.stripe_checkout_session_id = None
        if project.status == "active":
            project.status = "draft"


def skills_list_for_user(user: User) -> list[str]:
    out: list[str] = []
    if user.profession_type:
        out.append(user.profession_type)
    if user.skills:
        for s in user.skills.split(","):
            t = s.strip()
            if t and t not in out:
                out.append(t)
    return out[:12]


def expires_at_from_days(days: int) -> datetime:
    return datetime.now(timezone.utc) + timedelta(days=days)


def default_expires_at() -> datetime:
    return expires_at_from_days(7)


def net_for_percentage(total_amount: Decimal, percentage: Decimal) -> Decimal:
    bd = calculate_member_breakdown(total_amount, percentage)
    return bd["net_amount"]
