"""Router webhook Stripe."""

import logging
from decimal import Decimal
from datetime import datetime, timezone
from uuid import UUID

import stripe

logger = logging.getLogger(__name__)
from fastapi import APIRouter, Request, HTTPException, Header
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.config import get_settings
from app.database import async_session_maker
from app.models import Project, Payment, TeamMember, User
from app.services.payment_service import (
    calculate_brok_fee,
    calculate_stripe_fee,
    calculate_member_breakdown,
)
from app.services.notification_service import notify_project_paid
from app.services.timeline_service import emit_timeline_event

router = APIRouter()
settings = get_settings()
if settings.stripe_secret_key:
    stripe.api_key = settings.stripe_secret_key


@router.post("/stripe")
async def stripe_webhook(
    request: Request,
    stripe_signature: str | None = Header(None, alias="Stripe-Signature"),
):
    """
    Riceve eventi Stripe.
    checkout.session.completed -> split a ogni membro via Transfer, aggiorna paid, crea Payment
    payment_intent.payment_failed -> aggiorna status failed
    """
    if not settings.stripe_webhook_secret:
        raise HTTPException(status_code=500, detail="Webhook secret non configurato")

    payload = await request.body()
    try:
        event = stripe.Webhook.construct_event(
            payload, stripe_signature or "", settings.stripe_webhook_secret
        )
    except ValueError:
        raise HTTPException(status_code=400, detail="Payload non valido")
    except stripe.SignatureVerificationError:
        raise HTTPException(status_code=400, detail="Firma webhook non valida")

    if event["type"] == "checkout.session.completed":
        session = event["data"]["object"]
        project_id = session.get("metadata", {}).get("project_id")
        payment_intent_id = session.get("payment_intent")
        if not project_id or not payment_intent_id:
            logger.warning("checkout.session.completed: mancano metadata.project_id o payment_intent")
            return {"received": True}

        # source_transaction richiede il Charge ID, non il PaymentIntent ID
        charge_id = None
        try:
            pi = stripe.PaymentIntent.retrieve(payment_intent_id)
            charge_id = pi.get("latest_charge")
            if isinstance(charge_id, dict):
                charge_id = charge_id.get("id") if charge_id else None
        except stripe.StripeError as e:
            logger.error("Impossibile recuperare PaymentIntent %s: %s", payment_intent_id, e)
            return {"received": True}

        async with async_session_maker() as db:
            result = await db.execute(
                select(Project)
                .options(
                    selectinload(Project.team_members).selectinload(TeamMember.user)
                )
                .where(Project.id == UUID(project_id))
            )
            project = result.scalar_one_or_none()
            if project and project.status != "paid":
                amount_total = session.get("amount_total", 0) / 100
                brok_fee = calculate_brok_fee(amount_total)
                stripe_fee_val = calculate_stripe_fee(amount_total)
                net_total = amount_total - brok_fee - stripe_fee_val
                transfer_group = f"project_{project_id}"

                # Split: Transfer a ogni membro con Connect attivo
                for member in project.team_members or []:
                    user = member.user
                    if not user or not user.stripe_account_id:
                        logger.warning(
                            "Membro %s (%s) senza stripe_account_id - salta transfer",
                            member.id,
                            getattr(user, "email", "?") if user else "no user",
                        )
                        continue
                    breakdown = calculate_member_breakdown(
                        Decimal(str(amount_total)),
                        Decimal(str(member.percentage)),
                    )
                    net_cents = int(float(breakdown["net_amount"]) * 100)
                    if net_cents <= 0:
                        continue
                    try:
                        transfer_params = {
                            "amount": net_cents,
                            "currency": "eur",
                            "destination": user.stripe_account_id,
                            "transfer_group": transfer_group,
                            "metadata": {"project_id": project_id, "member_id": str(member.id)},
                        }
                        if charge_id:
                            transfer_params["source_transaction"] = charge_id
                        t = stripe.Transfer.create(**transfer_params)
                        member.stripe_transfer_id = t.id
                        member.amount = breakdown["net_amount"]
                        logger.info("Transfer %s creato per membro %s: %d cent", t.id, member.id, net_cents)
                    except stripe.StripeError as e:
                        logger.exception("Transfer fallito per membro %s (%s): %s", member.id, user.stripe_account_id, e)
                        # Continua con gli altri; Stripe ritenterà il webhook in caso di 500

                project.status = "paid"
                payment = Payment(
                    project_id=project.id,
                    total_amount=amount_total,
                    brok_fee=brok_fee,
                    stripe_fee=stripe_fee_val,
                    net_amount=net_total,
                    status="completed",
                    stripe_event_id=event.get("id"),
                    paid_at=datetime.now(timezone.utc),
                )
                db.add(payment)
                await emit_timeline_event(
                    db,
                    project.id,
                    "project_paid",
                    f"Pagamento ricevuto (€{amount_total:.2f})",
                    payload={"amount": amount_total, "stripe_event_id": event.get("id")},
                )
                await notify_project_paid(db, project)
                await db.commit()

    elif event["type"] == "payment_intent.payment_failed":
        payment_intent = event["data"]["object"]
        async with async_session_maker() as db:
            result = await db.execute(
                select(Project).where(
                    Project.stripe_payment_intent_id == payment_intent.get("id")
                )
            )
            project = result.scalar_one_or_none()
            if project:
                project.status = "failed"
                await emit_timeline_event(
                    db,
                    project.id,
                    "payment_failed",
                    "Pagamento non riuscito",
                    payload={"payment_intent_id": payment_intent.get("id")},
                )
                await db.commit()

    elif event["type"] == "account.updated":
        account = event["data"]["object"]
        account_id = account.get("id")
        if not account_id:
            return {"received": True}
        charges_enabled = account.get("charges_enabled", False)
        payouts_enabled = account.get("payouts_enabled", False)
        new_status = "active" if (charges_enabled and payouts_enabled) else "pending"
        async with async_session_maker() as db:
            result = await db.execute(
                select(User).where(User.stripe_account_id == account_id)
            )
            user = result.scalar_one_or_none()
            if user:
                user.stripe_account_status = new_status
                await db.commit()

    return {"received": True}
