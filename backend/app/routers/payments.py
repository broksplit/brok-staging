"""Router pagamenti (payment link, receipt)."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import get_settings
from app.database import get_db
from app.models import Project, ProjectPositionSlot, TeamInvitation, TeamMember, User
from app.routers.dependencies import get_current_user
from app.services.notification_service import notify_payment_link_ready
from app.services.timeline_service import emit_timeline_event

router = APIRouter()
settings = get_settings()


@router.post("/{project_id}/payment-link")
async def create_payment_link(
    project_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """
    Genera link Stripe Checkout per il pagamento.
    Richiede che la somma delle percentuali dei membri sia 100%.
    """
    result = await db.execute(
        select(Project)
        .options(selectinload(Project.team_members))
        .where(Project.id == project_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id != user.id:
        raise HTTPException(status_code=403, detail="Solo il capofila può generare il link")
    if project.status != "draft":
        raise HTTPException(
            status_code=400,
            detail="Il progetto ha già un link di pagamento o è stato pagato",
        )

    pend = await db.execute(
        select(TeamInvitation).where(
            TeamInvitation.project_id == project_id,
            TeamInvitation.status.in_(("pending", "countered")),
        )
    )
    if pend.scalars().first():
        raise HTTPException(
            status_code=400,
            detail="Aspetta che tutti i collaboratori accettino gli inviti prima di generare il link",
        )

    open_sl = await db.execute(
        select(ProjectPositionSlot).where(
            ProjectPositionSlot.project_id == project_id,
            ProjectPositionSlot.status == "open",
        )
    )
    if open_sl.scalars().first():
        raise HTTPException(
            status_code=400,
            detail="Completa o rimuovi le posizioni aperte nel team prima di generare il link",
        )

    lead_u = await db.get(User, project.lead_id)
    if not lead_u or lead_u.stripe_account_status != "active":
        raise HTTPException(
            status_code=400,
            detail="Collega il tuo account Stripe (Connect) prima di generare il link di pagamento",
        )

    members = project.team_members or []
    total_pct = sum(float(m.percentage) for m in members if m.membership_status == "active")
    if abs(total_pct - 100) > 0.01:
        raise HTTPException(
            status_code=400,
            detail=f"La somma delle percentuali deve essere 100% (attuale: {total_pct}%)",
        )

    if not settings.stripe_secret_key:
        raise HTTPException(
            status_code=503,
            detail="Stripe non configurato. Aggiungi STRIPE_SECRET_KEY in .env",
        )

    # Se la chiave è un placeholder, restituisci link di test (per sviluppo senza Stripe)
    key = settings.stripe_secret_key
    if "..." in key or key == "sk_test_" or len(key) < 30:
        project.payment_link = f"{settings.frontend_url}/payment-success?project_id={project_id}&dev=1"
        project.status = "active"
        await emit_timeline_event(
            db,
            project_id,
            "payment_link_generated",
            "Link di pagamento generato (test)",
            actor_user_id=user.id,
            payload={"amount": float(project.total_amount)},
        )
        await notify_payment_link_ready(db, project)
        await db.commit()
        return {
            "payment_link": project.payment_link,
            "session_id": None,
            "message": "Link di test (configura STRIPE_SECRET_KEY per pagamenti reali)",
        }

    import stripe

    stripe.api_key = settings.stripe_secret_key
    total_amount_eur = float(project.total_amount)
    total_cents = int(total_amount_eur * 100)
    success_url = f"{settings.frontend_url}/payment-success?project_id={project_id}"
    cancel_url = f"{settings.frontend_url}/projects/{project_id}"

    # SEPA debit ha limite Stripe di €10.000 per sessione. Oltre, solo carta.
    if total_amount_eur > 10_000:
        payment_methods = ["card"]
    else:
        payment_methods = ["card", "sepa_debit"]

    session_params: dict = {
        "payment_method_types": payment_methods,
        "line_items": [
            {
                "price_data": {
                    "currency": "eur",
                    "unit_amount": total_cents,
                    "product_data": {
                        "name": f"Progetto: {project.title}",
                        "description": project.description or "",
                    },
                },
                "quantity": 1,
            }
        ],
        "mode": "payment",
        "success_url": success_url,
        "cancel_url": cancel_url,
        "metadata": {
            "project_id": str(project_id),
            "project_title": project.title,
        },
    }
    # Separate charges and transfers: pagamento va al platform, poi split a ogni membro.
    # NON usare application_fee_amount: è valido solo per direct/destination charges.
    # La fee brøk resta sulla platform perché trasferiamo (gross - brok_fee - stripe_fee) a ogni membro.
    session_params["payment_intent_data"] = {
        "transfer_group": f"project_{project_id}",
    }

    try:
        session = stripe.checkout.Session.create(**session_params)
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Errore Stripe: {str(e)}",
        )

    project.payment_link = session.get("url")
    project.stripe_checkout_session_id = session.get("id")
    project.status = "active"
    await emit_timeline_event(
        db,
        project_id,
        "payment_link_generated",
        "Link di pagamento generato",
        actor_user_id=user.id,
        payload={"amount": float(project.total_amount)},
    )
    await notify_payment_link_ready(db, project)
    await db.commit()

    return {
        "payment_link": project.payment_link,
        "session_id": session.get("id"),
    }
