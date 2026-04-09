"""Servizio integrazione Stripe Connect e Checkout."""

from decimal import Decimal
from typing import Any

import stripe

from app.config import get_settings
from app.services.payment_service import calculate_brok_fee, calculate_stripe_fee

settings = get_settings()
if settings.stripe_secret_key:
    stripe.api_key = settings.stripe_secret_key


def create_connect_account_link(account_id: str, refresh_url: str, return_url: str) -> str:
    """Crea link onboarding Stripe Connect Express."""
    account_link = stripe.AccountLink.create(
        account=account_id,
        refresh_url=refresh_url,
        return_url=return_url,
        type="account_onboarding",
    )
    return account_link["url"]


def create_checkout_session(
    project_id: str,
    total_amount_cents: int,
    client_email: str | None,
    success_url: str,
    cancel_url: str,
    application_fee_cents: int,
    transfer_data_list: list[dict[str, Any]],
    metadata: dict[str, str],
) -> dict:
    """
    Crea Stripe Checkout Session con Destination Charges.
    transfer_data_list: lista di {"amount": cents, "destination": stripe_account_id}
    """
    line_items = [
        {
            "price_data": {
                "currency": "eur",
                "unit_amount": total_amount_cents,
                "product_data": {
                    "name": f"Progetto brøk - {metadata.get('project_title', 'Pagamento')}",
                    "description": metadata.get("project_description", ""),
                },
            },
            "quantity": 1,
        }
    ]

    session_params: dict[str, Any] = {
        "payment_method_types": ["card", "sepa_debit"],
        "line_items": line_items,
        "mode": "payment",
        "success_url": success_url,
        "cancel_url": cancel_url,
        "application_fee_amount": application_fee_cents,
        "metadata": metadata,
    }

    if client_email:
        session_params["customer_email"] = client_email

    session = stripe.checkout.Session.create(**session_params)

    # Per Destination Charges, gli split ai collaboratori vengono gestiti
    # dopo il pagamento via webhook (Transfer). Checkout non supporta multipli
    # transfer_data inline. Usiamo PaymentIntent con transfer_data dopo.
    # Stripe Checkout in mode=payment crea un PaymentIntent automaticamente.
    # Per split complessi si usa tipicamente:
    # - Setup con payment_intent_data e transfer_data per il capofila
    # - Poi Transfer separati ai collaboratori nel webhook

    return {
        "session_id": session["id"],
        "url": session["url"],
    }


def create_express_account() -> dict:
    """Crea account Stripe Connect Express."""
    account = stripe.Account.create(
        type="express",
        country="IT",
        capabilities={"transfers": {"requested": True}},
    )
    return {"id": account["id"]}
