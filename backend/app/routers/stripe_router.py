"""Router Stripe - onboarding Connect."""

import stripe
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db
from app.models import User
from app.routers.dependencies import get_current_user

router = APIRouter()
settings = get_settings()

if settings.stripe_secret_key:
    stripe.api_key = settings.stripe_secret_key


@router.get("/onboarding-link")
async def get_onboarding_link(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Genera il link per connettere l'account Stripe Express del professionista.
    Se non ha ancora stripe_account_id, crea l'account prima.
    """
    if not settings.stripe_secret_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Stripe non configurato",
        )

    # DEBUG temporaneo
    key_preview = (settings.stripe_secret_key or "")[:12] + "..." if settings.stripe_secret_key else "None"
    print(f"DEBUG Stripe: account_id={getattr(user, 'stripe_account_id', None)}, key={key_preview}")

    frontend = (settings.frontend_url or "http://localhost:5173").rstrip("/")
    refresh_url = f"{frontend}/stripe/refresh"
    return_url = f"{frontend}/stripe/callback"

    try:
        if not user.stripe_account_id:
            account = stripe.Account.create(
                type="express",
                country="IT",
                email=user.email,
                capabilities={
                    "transfers": {"requested": True},
                    "card_payments": {"requested": True},
                },
                business_type="individual",
                individual={
                    "email": user.email,
                },
            )
            stmt = select(User).where(User.id == user.id)
            result = await db.execute(stmt)
            user_row = result.scalar_one()
            user_row.stripe_account_id = account.id
            user_row.stripe_account_status = "pending"
            await db.commit()
            await db.refresh(user_row)
            user = user_row
            account_id = account.id
        else:
            account_id = user.stripe_account_id

        account_link = stripe.AccountLink.create(
            account=account_id,
            refresh_url=refresh_url,
            return_url=return_url,
            type="account_onboarding",
        )
        return {"url": account_link.url}

    except stripe.error.StripeError as e:
        err_msg = str(e)
        print(f"DEBUG Stripe error: {e}")
        # Messaggio user-friendly se Connect non è attivato
        if "signed up for Connect" in err_msg or "connect" in err_msg.lower():
            raise HTTPException(
                status_code=400,
                detail="Stripe Connect non è abilitato. Vai su https://dashboard.stripe.com/connect e attiva Connect per il tuo account.",
            )
        raise HTTPException(status_code=400, detail=err_msg)


@router.post("/sync-account")
async def sync_stripe_account(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Sincronizza lo stato dell'account Stripe dopo il ritorno dall'onboarding.
    Chiama l'API Stripe per verificare charges_enabled e payouts_enabled.
    """
    if not settings.stripe_secret_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Stripe non configurato",
        )
    if not user.stripe_account_id:
        return {"status": "pending", "message": "Nessun account Stripe collegato"}

    try:
        account = stripe.Account.retrieve(user.stripe_account_id)
        charges_enabled = account.get("charges_enabled", False)
        payouts_enabled = account.get("payouts_enabled", False)
        new_status = "active" if (charges_enabled and payouts_enabled) else "pending"

        stmt = select(User).where(User.id == user.id)
        result = await db.execute(stmt)
        user_row = result.scalar_one()
        user_row.stripe_account_status = new_status
        await db.commit()

        return {"status": new_status}
    except stripe.error.StripeError as e:
        print(f"DEBUG Stripe sync error: {e}")
        raise HTTPException(status_code=400, detail=str(e))
