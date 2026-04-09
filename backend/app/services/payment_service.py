"""Servizio calcolo fee e logica pagamenti."""

from decimal import Decimal


def calculate_brok_fee(amount: float) -> float:
    """
    Calcola la fee brøk sull'importo.
    1,5% sotto 5.000€, 1,2% da 5.000 a 50.000€, 1% oltre 50.000€.
    """
    amount_float = float(amount)
    if amount_float < 5000:
        return amount_float * 0.015
    elif amount_float <= 50000:
        return amount_float * 0.012
    else:
        return amount_float * 0.010


def calculate_stripe_fee(amount: float) -> float:
    """Fee Stripe: 1,2% a carico del capofila."""
    return float(amount) * 0.012


def calculate_member_breakdown(
    total_amount: Decimal,
    percentage: Decimal,
) -> dict[str, Decimal]:
    """
    Calcola breakdown per un singolo membro: lordo, fee brøk, fee Stripe, netto.
    """
    gross = total_amount * (percentage / 100)
    brok_fee = Decimal(str(calculate_brok_fee(float(gross))))
    stripe_fee = Decimal(str(calculate_stripe_fee(float(gross))))
    net = gross - brok_fee - stripe_fee
    return {
        "gross_amount": gross,
        "brok_fee": brok_fee,
        "stripe_fee": stripe_fee,
        "net_amount": net,
    }
