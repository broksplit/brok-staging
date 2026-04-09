"""Router progetti e team members."""

from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.sql import exists
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import get_settings
from app.database import get_db
from app.models import Project, ProjectPositionSlot, TeamInvitation, TeamMember, User
from app.routers.dependencies import get_current_user
from app.schemas.invitation import CreateInvitationRequest, TeamInvitationCreateResponse
from app.schemas.project import (
    MemberFeeBreakdown,
    PositionSlotBrief,
    PositionSlotCreate,
    ProjectCreate,
    ProjectInvitationBrief,
    ProjectResponse,
    ProjectUpdate,
    TeamMemberCreate,
    TeamMemberResponse,
    TeamMemberUpdate,
)
from app.services.email_service import invitation_received_email
from app.services.invitation_service import (
    expires_at_from_days,
    expire_stale_invitations,
    get_chief_team_member,
    invalidate_project_payment_if_generated,
    sum_allocated_percentages,
)
from app.services.notification_service import notify_added_to_team, notify_project_cancelled, notify_user
from app.services.payment_service import (
    calculate_brok_fee,
    calculate_member_breakdown,
    calculate_stripe_fee,
)
from app.services.timeline_service import emit_timeline_event

router = APIRouter()
settings = get_settings()


def _project_load_options():
    return [
        selectinload(Project.team_members).selectinload(TeamMember.user),
        selectinload(Project.team_invitations)
        .selectinload(TeamInvitation.invited_user)
        .selectinload(User.professional_profile),
        selectinload(Project.position_slots),
    ]


@router.post("", response_model=ProjectResponse)
async def create_project(
    body: ProjectCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Crea un nuovo progetto."""
    project = Project(
        title=body.title,
        description=body.description,
        lead_id=user.id,
        total_amount=body.total_amount,
        client_name=body.client_name,
        client_email=body.client_email,
        is_express=body.is_express,
    )
    db.add(project)
    await db.flush()
    await db.refresh(project)
    await emit_timeline_event(
        db,
        project.id,
        "project_created",
        f"Progetto creato: {project.title}",
        actor_user_id=user.id,
    )
    return _project_to_response(project, [], user.id)


@router.get("", response_model=list[ProjectResponse])
async def list_projects(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Lista progetti dell'utente (come capofila o membro)."""
    subq = exists().where(
        (TeamMember.project_id == Project.id) & (TeamMember.user_id == user.id)
    )
    result = await db.execute(
        select(Project)
        .options(*_project_load_options())
        .where(or_(Project.lead_id == user.id, subq))
    )
    projects = result.scalars().all()
    return [_project_to_response(p, p.team_members or [], user.id) for p in projects]


@router.get("/{project_id}", response_model=ProjectResponse)
async def get_project(
    project_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Dettaglio progetto."""
    await expire_stale_invitations(db)
    await db.commit()
    result = await db.execute(
        select(Project)
        .options(*_project_load_options())
        .where(Project.id == project_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id != user.id and not any(
        m.user_id == user.id for m in (project.team_members or [])
    ):
        raise HTTPException(status_code=403, detail="Accesso negato")

    return _project_to_response(project, project.team_members or [], user.id)


@router.put("/{project_id}", response_model=ProjectResponse)
async def update_project(
    project_id: UUID,
    body: ProjectUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Aggiorna progetto. Draft: tutto. Active: solo titolo, descrizione, cliente."""
    result = await db.execute(
        select(Project)
        .options(*_project_load_options())
        .where(Project.id == project_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id != user.id:
        raise HTTPException(status_code=403, detail="Solo il capofila può modificare")
    if project.status not in ("draft", "active"):
        raise HTTPException(
            status_code=400,
            detail="Impossibile modificare un progetto pagato o annullato",
        )

    if body.title is not None:
        project.title = body.title
    if body.description is not None:
        project.description = body.description
    if body.client_name is not None:
        project.client_name = body.client_name
    if body.client_email is not None:
        project.client_email = body.client_email
    # Importo e team solo in draft
    if project.status == "draft":
        if body.total_amount is not None:
            project.total_amount = body.total_amount

    await emit_timeline_event(
        db,
        project_id,
        "project_updated",
        "Progetto modificato",
        actor_user_id=user.id,
    )
    await db.commit()
    await db.refresh(project)
    return _project_to_response(project, project.team_members or [], user.id)


@router.delete("/{project_id}")
async def delete_project(
    project_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Elimina progetto (solo se draft o cancelled)."""
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id != user.id:
        raise HTTPException(status_code=403, detail="Solo il capofila può eliminare")
    if project.status not in ("draft", "cancelled"):
        raise HTTPException(
            status_code=400,
            detail="Solo i progetti in bozza o annullati possono essere eliminati",
        )
    await db.delete(project)
    await db.commit()
    return {"message": "Progetto eliminato"}


@router.post("/{project_id}/cancel", response_model=ProjectResponse)
async def cancel_project(
    project_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Annulla progetto (solo se active)."""
    result = await db.execute(
        select(Project)
        .options(*_project_load_options())
        .where(Project.id == project_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id != user.id:
        raise HTTPException(status_code=403, detail="Solo il capofila può annullare")
    if project.status != "active":
        raise HTTPException(
            status_code=400,
            detail="Solo i progetti attivi (in attesa di pagamento) possono essere annullati",
        )
    project.status = "cancelled"
    await emit_timeline_event(
        db,
        project.id,
        "project_cancelled",
        "Progetto annullato",
        actor_user_id=user.id,
    )
    await notify_project_cancelled(db, project)
    await db.commit()
    await db.refresh(project)
    return _project_to_response(project, project.team_members or [], user.id)


@router.post("/{project_id}/promote", response_model=ProjectResponse)
async def promote_project(
    project_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Promuove un progetto express a progetto completo."""
    result = await db.execute(
        select(Project)
        .options(*_project_load_options())
        .where(Project.id == project_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id != user.id:
        raise HTTPException(status_code=403, detail="Solo il capofila può promuovere")
    if not project.is_express:
        raise HTTPException(status_code=400, detail="Il progetto è già un progetto completo")

    project.is_express = False
    await emit_timeline_event(
        db,
        project.id,
        "project_updated",
        "Progetto convertito da Express a Progetto completo",
        actor_user_id=user.id,
    )
    await db.commit()
    await db.refresh(project)
    return _project_to_response(project, project.team_members or [], user.id)


@router.post("/{project_id}/duplicate", response_model=ProjectResponse)
async def duplicate_project(
    project_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Duplica progetto come nuovo draft."""
    result = await db.execute(
        select(Project)
        .options(selectinload(Project.team_members).selectinload(TeamMember.user))
        .where(Project.id == project_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id != user.id:
        raise HTTPException(status_code=403, detail="Solo il capofila può duplicare")

    new_project = Project(
        title=f"{project.title} (copia)",
        description=project.description,
        lead_id=user.id,
        total_amount=project.total_amount,
        status="draft",
        client_name=project.client_name,
        client_email=project.client_email,
        is_express=project.is_express,
    )
    db.add(new_project)
    await db.flush()

    for m in project.team_members or []:
        member = TeamMember(
            project_id=new_project.id,
            user_id=m.user_id,
            invited_email=m.invited_email,
            percentage=m.percentage,
            amount=new_project.total_amount * (m.percentage / 100),
            role=m.role,
            membership_status=getattr(m, "membership_status", None) or "active",
        )
        db.add(member)

    await emit_timeline_event(
        db,
        new_project.id,
        "project_updated",
        f"Progetto duplicato da «{project.title}»",
        actor_user_id=user.id,
        payload={"source_project_id": str(project_id)},
    )
    await db.commit()
    await db.refresh(new_project)
    result2 = await db.execute(
        select(Project)
        .options(*_project_load_options())
        .where(Project.id == new_project.id)
    )
    dup = result2.scalar_one()
    return _project_to_response(dup, dup.team_members or [], user.id)


@router.post("/{project_id}/invitations", response_model=TeamInvitationCreateResponse)
async def create_team_invitation(
    project_id: UUID,
    body: CreateInvitationRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    await expire_stale_invitations(db)
    await db.commit()
    result = await db.execute(
        select(Project)
        .options(*_project_load_options())
        .where(Project.id == project_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id != user.id:
        raise HTTPException(status_code=403, detail="Solo il capofila può invitare")
    if project.status != "draft":
        raise HTTPException(status_code=400, detail="Progetto non modificabile")
    if body.invited_user_id == user.id:
        raise HTTPException(status_code=400, detail="Non puoi invitare te stesso")

    invited = await db.execute(select(User).where(User.id == body.invited_user_id))
    invited_u = invited.scalar_one_or_none()
    if not invited_u:
        raise HTTPException(status_code=404, detail="Utente non trovato")

    existing_q = select(TeamInvitation).where(
        TeamInvitation.project_id == project_id,
        TeamInvitation.invited_user_id == body.invited_user_id,
        TeamInvitation.status == "pending",
    )
    if body.position_slot_id:
        existing_q = existing_q.where(TeamInvitation.position_slot_id == body.position_slot_id)
    else:
        existing_q = existing_q.where(TeamInvitation.position_slot_id.is_(None))
    existing_inv = await db.execute(existing_q)
    if existing_inv.scalar_one_or_none():
        raise HTTPException(
            status_code=400,
            detail="Hai già un invito in attesa per questo utente su questa posizione",
        )

    total_proj = Decimal(str(project.total_amount))
    slot_row: ProjectPositionSlot | None = None
    if body.position_slot_id:
        sr = await db.execute(
            select(ProjectPositionSlot).where(
                ProjectPositionSlot.id == body.position_slot_id,
                ProjectPositionSlot.project_id == project_id,
            )
        )
        slot_row = sr.scalar_one_or_none()
        if not slot_row:
            raise HTTPException(status_code=404, detail="Posizione non trovata")
        if slot_row.status != "open":
            raise HTTPException(status_code=400, detail="Posizione già coperta")
        alloc_slot = await sum_allocated_percentages(db, project_id, project.lead_id)
        if alloc_slot > Decimal("100") + Decimal("0.001"):
            raise HTTPException(
                status_code=400,
                detail="La somma delle percentuali (team + posizioni) supera il 100%",
            )

    if body.proposed_gross_amount is not None:
        gross_amt = Decimal(str(body.proposed_gross_amount)).quantize(Decimal("0.01"))
        if gross_amt <= 0 or gross_amt > total_proj:
            raise HTTPException(status_code=400, detail="Importo lordo non valido rispetto al progetto")
        pct = (gross_amt / total_proj * Decimal("100")).quantize(Decimal("0.01"))
        if pct <= 0:
            raise HTTPException(status_code=400, detail="Importo troppo basso")
        proposed_amt = gross_amt
    else:
        pct = Decimal(str(body.proposed_percentage))
        proposed_amt = (total_proj * (pct / Decimal("100"))).quantize(Decimal("0.01"))

    if slot_row:
        slot_pct = Decimal(str(slot_row.percentage))
        if pct - slot_pct > Decimal("0.02"):
            raise HTTPException(
                status_code=400,
                detail="La proposta supera il budget massimo previsto per questa posizione",
            )
        if body.proposed_gross_amount is None and abs(pct - slot_pct) > Decimal("0.02"):
            raise HTTPException(
                status_code=400,
                detail="La percentuale deve coincidere con la posizione oppure usa importo lordo",
            )
    else:
        alloc2 = await sum_allocated_percentages(db, project_id, project.lead_id)
        if alloc2 + pct > Decimal("100") + Decimal("0.001"):
            raise HTTPException(
                status_code=400,
                detail="La somma delle percentuali (team + inviti) supererebbe il 100%",
            )

    if any(
        m.user_id == body.invited_user_id
        for m in (project.team_members or [])
        if m.membership_status == "active"
    ):
        raise HTTPException(status_code=400, detail="Utente già nel team")

    inv_role = body.role
    if slot_row and not (inv_role and inv_role.strip()):
        inv_role = (slot_row.specific_role or slot_row.macro_category or "").strip() or None

    exp = expires_at_from_days(body.offer_valid_days)
    inv = TeamInvitation(
        project_id=project_id,
        invited_user_id=body.invited_user_id,
        chief_id=user.id,
        position_slot_id=body.position_slot_id,
        proposed_percentage=pct,
        proposed_amount=proposed_amt,
        role=inv_role,
        message=body.message,
        expires_at=exp,
    )
    db.add(inv)
    await db.flush()
    await db.refresh(inv)

    offer_desc = (
        f"€{proposed_amt} ({pct}%)" if body.proposed_gross_amount is not None else f"{pct}%"
    )
    await emit_timeline_event(
        db,
        project_id,
        "member_invited",
        f"Invito inviato a {invited_u.full_name} ({offer_desc})",
        actor_user_id=user.id,
        payload={
            "invitation_id": str(inv.id),
            "invited_user_id": str(body.invited_user_id),
            "percentage": float(pct),
            "gross_amount": float(proposed_amt),
            "role": inv.role,
        },
    )

    await notify_user(
        db,
        body.invited_user_id,
        "invitation_received",
        f"Nuova proposta: {project.title}",
        f"{user.full_name} ti ha invitato a collaborare.",
        "/invitations",
        project.id,
        data={"invitation_id": str(inv.id), "project_id": str(project.id)},
    )

    await db.commit()

    bd = calculate_member_breakdown(project.total_amount, pct)
    background_tasks.add_task(
        invitation_received_email,
        to_email=invited_u.email,
        chief_name=user.full_name,
        project_title=project.title,
        proposed_pct=float(pct),
        proposed_amount=float(proposed_amt),
        net_amount=float(bd["net_amount"]),
        role=inv_role,
        message=body.message,
        expires_str=exp.strftime("%d %B %Y"),
        frontend_url=settings.frontend_url,
    )

    return TeamInvitationCreateResponse(
        id=inv.id,
        project_id=inv.project_id,
        invited_user_id=inv.invited_user_id,
        proposed_percentage=inv.proposed_percentage,
        proposed_amount=inv.proposed_amount,
        role=inv.role,
        message=inv.message,
        status=inv.status,
        expires_at=inv.expires_at,
        created_at=inv.created_at,
        position_slot_id=inv.position_slot_id,
    )


@router.post("/{project_id}/position-slots", response_model=PositionSlotBrief)
async def create_position_slot(
    project_id: UUID,
    body: PositionSlotCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Apre una posizione (macro + specifico): scala la quota capofila."""
    await expire_stale_invitations(db)
    await db.commit()
    result = await db.execute(
        select(Project)
        .options(*_project_load_options())
        .where(Project.id == project_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id != user.id:
        raise HTTPException(status_code=403, detail="Solo il capofila può definire le posizioni")
    if project.status != "draft":
        raise HTTPException(status_code=400, detail="Progetto non modificabile")

    chief_m = await get_chief_team_member(db, project_id, user.id)
    if not chief_m:
        raise HTTPException(status_code=400, detail="Capofila non nel team")
    pct = Decimal(str(body.percentage))
    if Decimal(str(chief_m.percentage)) < pct - Decimal("0.001"):
        raise HTTPException(status_code=400, detail="Quota capofila insufficiente")

    slot = ProjectPositionSlot(
        project_id=project_id,
        macro_category=body.macro_category.strip(),
        specific_role=body.specific_role.strip() if body.specific_role else None,
        percentage=pct,
        sort_order=body.sort_order,
    )
    db.add(slot)
    await db.flush()
    chief_m.percentage = Decimal(str(chief_m.percentage)) - pct

    await emit_timeline_event(
        db,
        project_id,
        "position_slot_created",
        f"Posizione: {slot.macro_category}"
        + (f" — {slot.specific_role}" if slot.specific_role else "")
        + f" ({pct}%)",
        actor_user_id=user.id,
        payload={"slot_id": str(slot.id), "percentage": float(pct)},
    )
    await db.commit()
    await db.refresh(slot)
    return PositionSlotBrief(
        id=slot.id,
        macro_category=slot.macro_category,
        specific_role=slot.specific_role,
        percentage=slot.percentage,
        status=slot.status,
        sort_order=slot.sort_order,
    )


@router.delete("/{project_id}/position-slots/{slot_id}")
async def delete_position_slot(
    project_id: UUID,
    slot_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Rimuove una posizione ancora aperta (restituisce quota al capofila)."""
    result = await db.execute(
        select(Project)
        .options(*_project_load_options())
        .where(Project.id == project_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id != user.id:
        raise HTTPException(status_code=403, detail="Solo il capofila")
    if project.status != "draft":
        raise HTTPException(status_code=400, detail="Progetto non modificabile")

    sr = await db.execute(
        select(ProjectPositionSlot).where(
            ProjectPositionSlot.id == slot_id,
            ProjectPositionSlot.project_id == project_id,
        )
    )
    slot = sr.scalar_one_or_none()
    if not slot:
        raise HTTPException(status_code=404, detail="Posizione non trovata")
    if slot.status != "open":
        raise HTTPException(status_code=400, detail="Posizione già coperta, non eliminabile")

    now = datetime.now(timezone.utc)
    inv_r = await db.execute(
        select(TeamInvitation).where(
            TeamInvitation.project_id == project_id,
            TeamInvitation.position_slot_id == slot_id,
            TeamInvitation.status.in_(("pending", "countered")),
        )
    )
    for inv in inv_r.scalars().all():
        inv.status = "declined"
        inv.responded_at = now
        inv.response_message = "Posizione annullata dal capofila."

    chief_m = await get_chief_team_member(db, project_id, user.id)
    if chief_m:
        chief_m.percentage = Decimal(str(chief_m.percentage)) + Decimal(str(slot.percentage))

    await db.delete(slot)
    await invalidate_project_payment_if_generated(db, project)
    await emit_timeline_event(
        db,
        project_id,
        "position_slot_removed",
        f"Posizione rimossa: {slot.macro_category}",
        actor_user_id=user.id,
        payload={"slot_id": str(slot_id)},
    )
    await db.commit()
    return {"ok": True}


@router.get("/{project_id}/invitations", response_model=list[ProjectInvitationBrief])
async def list_project_invitations(
    project_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    await expire_stale_invitations(db)
    await db.commit()
    result = await db.execute(
        select(Project)
        .options(*_project_load_options())
        .where(Project.id == project_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id != user.id:
        raise HTTPException(status_code=403, detail="Solo il capofila vede gli inviti")
    return _invitation_briefs(project)


@router.delete("/{project_id}/invitations/{invitation_id}")
async def revoke_team_invitation(
    project_id: UUID,
    invitation_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.services.invitation_service import invalidate_project_payment_if_generated, return_quota_to_chief

    result = await db.execute(
        select(TeamInvitation).where(
            TeamInvitation.id == invitation_id,
            TeamInvitation.project_id == project_id,
        )
    )
    inv = result.scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="Invito non trovato")
    if inv.chief_id != user.id:
        raise HTTPException(status_code=403, detail="Solo il capofila può revocare")
    if inv.status not in ("pending", "countered"):
        raise HTTPException(status_code=400, detail="Invito non revocabile")

    await return_quota_to_chief(db, inv)
    inv.status = "declined"
    inv.responded_at = datetime.now(timezone.utc)
    proj = await db.get(Project, project_id)
    if proj:
        await invalidate_project_payment_if_generated(db, proj)
    await emit_timeline_event(
        db,
        project_id,
        "member_invited",
        "Invito revocato",
        actor_user_id=user.id,
        payload={"invitation_id": str(invitation_id), "revoked": True},
    )
    await db.commit()
    return {"ok": True}


@router.post("/{project_id}/members", response_model=TeamMemberResponse)
async def add_team_member(
    project_id: UUID,
    body: TeamMemberCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Aggiungi membro al team."""
    result = await db.execute(
        select(Project)
        .options(selectinload(Project.team_members).selectinload(TeamMember.user))
        .where(Project.id == project_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id != user.id:
        raise HTTPException(status_code=403, detail="Solo il capofila può aggiungere membri")
    if project.status != "draft":
        raise HTTPException(status_code=400, detail="Progetto non modificabile")

    members = project.team_members or []
    total_pct = sum(float(m.percentage) for m in members) + float(body.percentage)
    if total_pct > 100:
        raise HTTPException(
            status_code=400,
            detail=f"La somma delle percentuali non può superare 100% (attuale: {total_pct}%)",
        )

    amount = project.total_amount * (body.percentage / 100)

    existing_user = None
    invited_email = None
    if body.user_id:
        if body.user_id != project.lead_id and not project.is_express:
            raise HTTPException(
                status_code=400,
                detail="Per aggiungere un collaboratore registrato invialo tramite Invito (POST /projects/.../invitations)",
            )
        user_result = await db.execute(select(User).where(User.id == body.user_id))
        existing_user = user_result.scalar_one_or_none()
        if not existing_user:
            raise HTTPException(status_code=404, detail="Utente selezionato non trovato")
    elif body.email:
        user_result = await db.execute(select(User).where(User.email == body.email))
        existing_user = user_result.scalar_one_or_none()
        invited_email = body.email if not existing_user else None
        if existing_user and existing_user.id != project.lead_id and not project.is_express:
            raise HTTPException(
                status_code=400,
                detail="Per collaboratori già registrati usa gli inviti (POST /projects/.../invitations)",
            )

    if existing_user and any(m.user_id == existing_user.id for m in members):
        raise HTTPException(status_code=400, detail="Utente già presente nel team")

    member = TeamMember(
        project_id=project_id,
        user_id=existing_user.id if existing_user else None,
        invited_email=invited_email,
        percentage=body.percentage,
        amount=amount,
        role=body.role,
    )
    db.add(member)
    await db.flush()
    await db.refresh(member)

    if existing_user and existing_user.id != project.lead_id:
        await notify_added_to_team(db, existing_user.id, project)

    return TeamMemberResponse(
        id=member.id,
        project_id=member.project_id,
        user_id=member.user_id,
        user_name=existing_user.full_name if existing_user else None,
        invited_email=member.invited_email,
        percentage=member.percentage,
        amount=member.amount,
        role=member.role,
        status=member.status,
        invitation_id=member.invitation_id,
        membership_status=member.membership_status,
    )


@router.put("/{project_id}/members/{member_id}", response_model=TeamMemberResponse)
async def update_team_member(
    project_id: UUID,
    member_id: UUID,
    body: TeamMemberUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Aggiorna percentuale/ruolo membro."""
    result = await db.execute(
        select(Project)
        .options(selectinload(Project.team_members).selectinload(TeamMember.user))
        .where(Project.id == project_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id != user.id:
        raise HTTPException(status_code=403, detail="Solo il capofila può modificare")
    if project.status != "draft":
        raise HTTPException(status_code=400, detail="Progetto non modificabile")

    member_result = await db.execute(
        select(TeamMember).where(
            TeamMember.id == member_id,
            TeamMember.project_id == project_id,
        )
    )
    member = member_result.scalar_one_or_none()
    if not member:
        raise HTTPException(status_code=404, detail="Membro non trovato")

    others_total = sum(
        float(m.percentage) for m in (project.team_members or []) if m.id != member_id
    )
    new_total = others_total + float(body.percentage)
    if new_total > 100:
        raise HTTPException(
            status_code=400,
            detail=f"La somma delle percentuali non può superare 100%",
        )

    member.percentage = body.percentage
    member.amount = project.total_amount * (body.percentage / 100)
    if body.role is not None:
        member.role = body.role

    await db.flush()
    await db.refresh(member)

    return TeamMemberResponse(
        id=member.id,
        project_id=member.project_id,
        user_id=member.user_id,
        user_name=None,
        invited_email=member.invited_email,
        percentage=member.percentage,
        amount=member.amount,
        role=member.role,
        status=member.status,
        invitation_id=member.invitation_id,
        membership_status=member.membership_status,
    )


@router.delete("/{project_id}/members/{member_id}")
async def remove_team_member(
    project_id: UUID,
    member_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Rimuovi membro dal team (solo bozza)."""
    result = await db.execute(
        select(Project)
        .options(selectinload(Project.team_members).selectinload(TeamMember.user))
        .where(Project.id == project_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id != user.id:
        raise HTTPException(status_code=403, detail="Solo il capofila può rimuovere membri")
    if project.status != "draft":
        raise HTTPException(status_code=400, detail="Progetto non modificabile")

    member_result = await db.execute(
        select(TeamMember).where(
            TeamMember.id == member_id,
            TeamMember.project_id == project_id,
        )
    )
    member = member_result.scalar_one_or_none()
    if not member:
        raise HTTPException(status_code=404, detail="Membro non trovato")
    if member.user_id == project.lead_id:
        raise HTTPException(status_code=400, detail="Non puoi rimuovere il capofila")

    uname = member.user.full_name if member.user else (member.invited_email or "Membro")
    await emit_timeline_event(
        db,
        project_id,
        "member_removed",
        f"{uname} rimosso dal team",
        actor_user_id=user.id,
        payload={"member_id": str(member.id)},
    )
    await db.delete(member)
    return {"message": "Membro rimosso"}


@router.get("/{project_id}/fee-breakdown")
async def get_fee_breakdown(
    project_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Calcola fee brøk, Stripe e importo netto per ciascun membro."""
    result = await db.execute(
        select(Project)
        .options(
            selectinload(Project.team_members).selectinload(TeamMember.user),
        )
        .where(Project.id == project_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id != user.id:
        raise HTTPException(status_code=403, detail="Accesso negato")

    total_amount = float(project.total_amount)
    total_brok_fee = calculate_brok_fee(total_amount)
    total_stripe_fee = calculate_stripe_fee(total_amount)

    members_breakdown: list[MemberFeeBreakdown] = []
    for m in project.team_members or []:
        if getattr(m, "membership_status", "active") != "active":
            continue
        bd = calculate_member_breakdown(project.total_amount, m.percentage)
        email = m.user.email if m.user else m.invited_email
        members_breakdown.append(
            MemberFeeBreakdown(
                member_id=m.id,
                email=email,
                role=m.role,
                percentage=m.percentage,
                gross_amount=bd["gross_amount"],
                brok_fee=bd["brok_fee"],
                stripe_fee=bd["stripe_fee"],
                net_amount=bd["net_amount"],
            )
        )

    return {
        "total_amount": total_amount,
        "total_brok_fee": total_brok_fee,
        "total_stripe_fee": total_stripe_fee,
        "members": members_breakdown,
    }


def _invitation_briefs(project: Project) -> list[ProjectInvitationBrief]:
    out: list[ProjectInvitationBrief] = []
    for inv in project.team_invitations or []:
        u = inv.invited_user
        avatar = None
        if u and u.professional_profile and u.professional_profile.avatar_url:
            avatar = u.professional_profile.avatar_url
        out.append(
            ProjectInvitationBrief(
                id=inv.id,
                invited_user_id=inv.invited_user_id,
                invited_user_name=u.full_name if u else "?",
                invited_user_avatar=avatar,
                proposed_percentage=inv.proposed_percentage,
                proposed_amount=inv.proposed_amount,
                role=inv.role,
                message=inv.message,
                status=inv.status,
                counter_percentage=inv.counter_percentage,
                response_message=inv.response_message,
                expires_at=inv.expires_at.isoformat(),
                created_at=inv.created_at.isoformat() if inv.created_at else "",
                responded_at=inv.responded_at.isoformat() if inv.responded_at else None,
                position_slot_id=str(inv.position_slot_id) if inv.position_slot_id else None,
            )
        )
    return out


def _project_to_response(
    project: Project,
    team_members: list[TeamMember],
    viewer_user_id: UUID | None = None,
) -> ProjectResponse:
    invites: list[ProjectInvitationBrief] = []
    slots_out: list[PositionSlotBrief] = []
    if viewer_user_id and project.lead_id == viewer_user_id:
        invites = _invitation_briefs(project)
        slots_sorted = sorted(
            project.position_slots or [],
            key=lambda s: (s.sort_order, s.created_at or datetime.min.replace(tzinfo=timezone.utc)),
        )
        slots_out = [
            PositionSlotBrief(
                id=s.id,
                macro_category=s.macro_category,
                specific_role=s.specific_role,
                percentage=s.percentage,
                status=s.status,
                sort_order=s.sort_order,
            )
            for s in slots_sorted
        ]

    return ProjectResponse(
        id=project.id,
        title=project.title,
        description=project.description,
        lead_id=project.lead_id,
        total_amount=project.total_amount,
        status=project.status,
        payment_link=project.payment_link,
        client_name=project.client_name,
        client_email=project.client_email,
        created_at=project.created_at.isoformat() if project.created_at else "",
        is_express=project.is_express or False,
        team_members=[
            TeamMemberResponse(
                id=m.id,
                project_id=m.project_id,
                user_id=m.user_id,
                user_name=m.user.full_name if m.user else None,
                invited_email=m.invited_email,
                percentage=m.percentage,
                amount=m.amount,
                role=m.role,
                status=m.status,
                invitation_id=m.invitation_id,
                membership_status=m.membership_status or "active",
            )
            for m in team_members
        ],
        team_invitations=invites,
        position_slots=slots_out,
    )
