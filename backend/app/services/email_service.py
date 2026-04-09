"""Invio email (dev: log se DEBUG_EMAIL=true)."""

import logging

from app.config import get_settings

logger = logging.getLogger(__name__)


def send_email(subject: str, to_email: str, body: str) -> None:
    settings = get_settings()
    if getattr(settings, "debug_email", True):
        logger.info(
            "[EMAIL debug] to=%s subject=%s\n%s",
            to_email,
            subject,
            body,
        )
        return
    # Produzione: integrare SMTP / provider
    logger.warning("Invio email non configurato (DEBUG_EMAIL=false ma SMTP assente)")


def invitation_received_email(
    *,
    to_email: str,
    chief_name: str,
    project_title: str,
    proposed_pct: float,
    proposed_amount: float,
    net_amount: float,
    role: str | None,
    message: str | None,
    expires_str: str,
    frontend_url: str,
) -> None:
    subj = f'{chief_name} ti ha invitato a collaborare su "{project_title}"'
    body = f"""Ciao,

{chief_name} ti ha proposto di unirti al suo team per il progetto:

📁 {project_title}
💰 La tua quota: {proposed_pct:.1f}% → €{proposed_amount:,.2f} (netto €{net_amount:,.2f})
"""
    if role:
        body += f"🎯 Ruolo: {role}\n"
    if message:
        body += f'💬 "{message}"\n'
    body += f"""
L'invito scade il {expires_str}.

Vedi la proposta: {frontend_url}/invitations

brøk · Il lavoro collaborativo senza pensieri fiscali
"""
    send_email(subj, to_email, body)


def simple_notify_email(to_email: str, subject: str, body: str) -> None:
    send_email(subject, to_email, body)
