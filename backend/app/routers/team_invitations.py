"""Azioni invito: ricevuti, accetta, rifiuta, controproposta, chief accetta controproposta."""

from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import get_settings
from app.database import get_db
from app.models import Project, ProjectPositionSlot, TeamInvitation, TeamMember, User
from app.routers.dependencies import get_current_user
from app.schemas.invitation import (
    CounterInvitationRequest,
    DeclineInvitationRequest,
    InvitationProjectSummary,
    ReceivedInvitationItem,
)
from app.services.email_service import invitation_received_email, simple_notify_email
from app.services.invitation_service import (
    decline_sibling_slot_invitations,
    expire_stale_invitations,
    fill_position_slot,
    invalidate_project_payment_if_generated,
    net_for_percentage,
    return_quota_to_chief,
    skills_list_for_user,
    get_chief_team_member,
)
from app.services.notification_service import notify_user
from app.services.payment_service import calculate_member_breakdown
from app.services.timeline_service import emit_timeline_event

router = APIRouter()
settings = get_settings()


async def _load_invitation(
    db: AsyncSession, invitation_id: UUID
) -> TeamInvitation | None:
    r = await db.execute(
        select(TeamInvitation)
        .where(TeamInvitation.id == invitation_id)
        .options(
            selectinload(TeamInvitation.project).selectinload(Project.team_members),
            selectinload(TeamInvitation.chief),
            selectinload(TeamInvitation.invited_user),
        )
    )
    return r.scalar_one_or_none()


@router.get("/received", response_model=list[ReceivedInvitationItem])
async def list_received_invitations(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    await expire_stale_invitations(db)
    await db.commit()

    r = await db.execute(
        select(TeamInvitation)
        .where(TeamInvitation.invited_user_id == user.id)
        .options(
            selectinload(TeamInvitation.project),
            selectinload(TeamInvitation.chief).selectinload(User.professional_profile),
        )
        .order_by(TeamInvitation.created_at.desc())
    )
    items: list[ReceivedInvitationItem] = []
    for inv in r.scalars().all():
        if inv.status not in ("pending", "countered", "accepted", "declined", "expired"):
            continue
        chief = inv.chief
        project = inv.project
        avatar = None
        if chief.professional_profile and chief.professional_profile.avatar_url:
            avatar = chief.professional_profile.avatar_url
        gross = project.total_amount * (inv.proposed_percentage / Decimal("100"))
        net = net_for_percentage(project.total_amount, inv.proposed_percentage)
        items.append(
            ReceivedInvitationItem(
                id=inv.id,
                project=InvitationProjectSummary(
                    id=project.id,
                    title=project.title,
                    description=project.description,
                    total_amount=project.total_amount,
                    chief_name=chief.full_name,
                    chief_avatar=avatar,
                    required_skills=skills_list_for_user(chief),
                ),
                proposed_percentage=inv.proposed_percentage,
                proposed_amount=gross,
                net_amount=net,
                role=inv.role,
                message=inv.message,
                status=inv.status,
                expires_at=inv.expires_at,
                created_at=inv.created_at,
            )
        )
    return items


@router.get("/pending-count")
async def pending_invitations_count(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    await expire_stale_invitations(db)
    await db.commit()
    r = await db.execute(
        select(TeamInvitation).where(
            TeamInvitation.invited_user_id == user.id,
            TeamInvitation.status == "pending",
        )
    )
    pending = len(r.scalars().all())
    r2 = await db.execute(
        select(TeamInvitation).where(
            TeamInvitation.invited_user_id == user.id,
            TeamInvitation.status == "countered",
        )
    )
    countered = len(r2.scalars().all())
    return {"count": pending + countered}


@router.post("/{invitation_id}/accept")
async def accept_invitation(
    invitation_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    await expire_stale_invitations(db)
    inv = await _load_invitation(db, invitation_id)
    if not inv:
        raise HTTPException(status_code=404, detail="Invito non trovato")
    if inv.invited_user_id != user.id:
        raise HTTPException(status_code=403, detail="Non è il tuo invito")
    if inv.status != "pending":
        raise HTTPException(status_code=400, detail="Invito non più valido")
    now = datetime.now(timezone.utc)
    if inv.expires_at < now:
        raise HTTPException(status_code=400, detail="Invito scaduto")

    pct = Decimal(str(inv.proposed_percentage))
    project = inv.project
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")

    if any(
        m.user_id == user.id
        for m in (project.team_members or [])
        if m.membership_status == "active"
    ):
        raise HTTPException(status_code=400, detail="Sei già nel team")

    amount = project.total_amount * (pct / Decimal("100"))
    member = TeamMember(
        project_id=inv.project_id,
        user_id=user.id,
        percentage=pct,
        amount=amount,
        role=inv.role,
        invitation_id=inv.id,
        membership_status="active",
        status="active",
    )
    db.add(member)
    inv.status = "accepted"
    inv.responded_at = now

    if inv.position_slot_id:
        await fill_position_slot(db, inv.position_slot_id)
        siblings = await decline_sibling_slot_invitations(
            db, inv.position_slot_id, inv.id, now=now
        )
        for s in siblings:
            await notify_user(
                db,
                s.invited_user_id,
                "invitation_superseded",
                f"Posizione coperta: {project.title}",
                "Un altro professionista ha accettato per questa posizione.",
                "/invitations",
                project.id,
                data={"invitation_id": str(s.id)},
            )

    await notify_user(
        db,
        inv.chief_id,
        "invitation_accepted",
        f"{user.full_name} ha accettato il tuo invito",
        f"Progetto: {project.title}",
        f"/projects/{project.id}",
        project.id,
        data={"invitation_id": str(inv.id)},
    )
    chief = await db.execute(select(User).where(User.id == inv.chief_id))
    chief_u = chief.scalar_one()
    simple_notify_email(
        chief_u.email,
        f"{user.full_name} ha accettato il tuo invito",
        f"Ha accettato di collaborare al progetto «{project.title}».",
    )
    await emit_timeline_event(
        db,
        project.id,
        "member_accepted",
        f"{user.full_name} ha accettato l'invito ({pct}%)",
        actor_user_id=user.id,
        payload={
            "invitation_id": str(inv.id),
            "percentage": float(pct),
            "role": inv.role,
        },
    )
    await db.commit()
    return {"ok": True}


@router.post("/{invitation_id}/decline")
async def decline_invitation(
    invitation_id: UUID,
    body: DeclineInvitationRequest | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    await expire_stale_invitations(db)
    inv = await _load_invitation(db, invitation_id)
    if not inv:
        raise HTTPException(status_code=404, detail="Invito non trovato")
    if inv.invited_user_id != user.id:
        raise HTTPException(status_code=403, detail="Non è il tuo invito")
    if inv.status not in ("pending", "countered"):
        raise HTTPException(status_code=400, detail="Invito non declinabile")

    project = inv.project
    await return_quota_to_chief(db, inv)
    inv.status = "declined"
    inv.responded_at = datetime.now(timezone.utc)
    if body and body.message:
        inv.response_message = body.message
    if project:
        await invalidate_project_payment_if_generated(db, project)

    await notify_user(
        db,
        inv.chief_id,
        "invitation_declined",
        f"{user.full_name} ha rifiutato l'invito",
        body.message if body and body.message else f"Progetto: {project.title if project else ''}",
        f"/projects/{inv.project_id}" if project else None,
        inv.project_id,
        data={"invitation_id": str(inv.id)},
    )
    chief = await db.execute(select(User).where(User.id == inv.chief_id))
    chief_u = chief.scalar_one()
    simple_notify_email(
        chief_u.email,
        f"{user.full_name} ha rifiutato la proposta",
        body.message or "Nessun messaggio.",
    )
    await emit_timeline_event(
        db,
        inv.project_id,
        "member_declined",
        f"{user.full_name} ha rifiutato l'invito",
        actor_user_id=user.id,
        payload={"invitation_id": str(inv.id)},
    )
    await db.commit()
    return {"ok": True}


@router.post("/{invitation_id}/counter")
async def counter_invitation(
    invitation_id: UUID,
    body: CounterInvitationRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    await expire_stale_invitations(db)
    inv = await _load_invitation(db, invitation_id)
    if not inv:
        raise HTTPException(status_code=404, detail="Invito non trovato")
    if inv.invited_user_id != user.id:
        raise HTTPException(status_code=403, detail="Non è il tuo invito")
    if inv.status != "pending":
        raise HTTPException(status_code=400, detail="Solo inviti in attesa possono essere controproposti")
    now = datetime.now(timezone.utc)
    if inv.expires_at < now:
        raise HTTPException(status_code=400, detail="Invito scaduto")

    chief_m = await get_chief_team_member(db, inv.project_id, inv.chief_id)
    if not chief_m:
        raise HTTPException(status_code=400, detail="Capofila non trovato nel team")

    old_eff = Decimal(str(inv.proposed_percentage))
    new_eff = Decimal(str(body.counter_percentage))
    delta = new_eff - old_eff

    siblings: list[TeamInvitation] = []
    if inv.position_slot_id:
        siblings = await decline_sibling_slot_invitations(
            db, inv.position_slot_id, inv.id, now=now
        )
        slot_r = await db.execute(
            select(ProjectPositionSlot).where(ProjectPositionSlot.id == inv.position_slot_id)
        )
        slot = slot_r.scalar_one_or_none()
        if slot:
            slot.percentage = new_eff

    chief_m.percentage = Decimal(str(chief_m.percentage)) - delta

    inv.counter_percentage = body.counter_percentage
    inv.response_message = body.response_message
    inv.status = "countered"
    inv.responded_at = now

    project = inv.project
    if project and siblings:
        for s in siblings:
            await notify_user(
                db,
                s.invited_user_id,
                "invitation_superseded",
                f"Gara chiusa: {project.title}",
                "Un altro candidato ha avviato una controproposta per la stessa posizione.",
                "/invitations",
                project.id,
                data={"invitation_id": str(s.id)},
            )
    await notify_user(
        db,
        inv.chief_id,
        "invitation_countered",
        f"Controproposta da {user.full_name}",
        f"Chiede il {body.counter_percentage}% sul progetto «{project.title if project else ''}»",
        f"/projects/{inv.project_id}",
        inv.project_id,
        data={"invitation_id": str(inv.id)},
    )
    chief = await db.execute(select(User).where(User.id == inv.chief_id))
    chief_u = chief.scalar_one()
    simple_notify_email(
        chief_u.email,
        f"Controproposta da {user.full_name}",
        f"Percentuale richiesta: {body.counter_percentage}%.\n{body.response_message or ''}",
    )
    await emit_timeline_event(
        db,
        inv.project_id,
        "member_countered",
        f"{user.full_name} ha proposto il {body.counter_percentage}%",
        actor_user_id=user.id,
        payload={
            "invitation_id": str(inv.id),
            "counter_percentage": float(body.counter_percentage),
        },
    )
    await db.commit()
    return {"ok": True}


@router.post("/{invitation_id}/accept-counter")
async def accept_counter(
    invitation_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    await expire_stale_invitations(db)
    inv = await _load_invitation(db, invitation_id)
    if not inv:
        raise HTTPException(status_code=404, detail="Invito non trovato")
    if inv.chief_id != user.id:
        raise HTTPException(status_code=403, detail="Solo il capofila può accettare la controproposta")
    if inv.status != "countered" or inv.counter_percentage is None:
        raise HTTPException(status_code=400, detail="Nessuna controproposta in sospeso")

    project = inv.project
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")

    invited = await db.execute(select(User).where(User.id == inv.invited_user_id))
    invited_u = invited.scalar_one_or_none()
    if not invited_u:
        raise HTTPException(status_code=404, detail="Utente non trovato")

    pct = Decimal(str(inv.counter_percentage))
    if any(
        m.user_id == inv.invited_user_id
        for m in (project.team_members or [])
        if m.membership_status == "active"
    ):
        raise HTTPException(status_code=400, detail="Utente già nel team")

    amount = project.total_amount * (pct / Decimal("100"))
    member = TeamMember(
        project_id=inv.project_id,
        user_id=inv.invited_user_id,
        percentage=pct,
        amount=amount,
        role=inv.role,
        invitation_id=inv.id,
        membership_status="active",
        status="active",
    )
    db.add(member)
    inv.status = "accepted"
    inv.responded_at = datetime.now(timezone.utc)

    if inv.position_slot_id:
        await fill_position_slot(db, inv.position_slot_id)
        now_ac = datetime.now(timezone.utc)
        siblings = await decline_sibling_slot_invitations(
            db, inv.position_slot_id, inv.id, now=now_ac
        )
        for s in siblings:
            await notify_user(
                db,
                s.invited_user_id,
                "invitation_superseded",
                f"Posizione coperta: {project.title}",
                "Un altro professionista è entrato in team per questa posizione.",
                "/invitations",
                project.id,
                data={"invitation_id": str(s.id)},
            )

    await notify_user(
        db,
        inv.invited_user_id,
        "counter_accepted",
        f"{user.full_name} ha accettato la tua controproposta",
        f"Progetto: {project.title}",
        f"/projects/{project.id}",
        project.id,
        data={"invitation_id": str(inv.id)},
    )
    simple_notify_email(
        invited_u.email,
        f"{user.full_name} ha accettato la tua controproposta",
        f"Sei nel team di «{project.title}» con il {pct}%.",
    )
    await emit_timeline_event(
        db,
        project.id,
        "member_accepted",
        f"Controproposta accettata: {invited_u.full_name} entra al {pct}%",
        actor_user_id=user.id,
        payload={"invitation_id": str(inv.id), "percentage": float(pct)},
    )
    await db.commit()
    return {"ok": True}
