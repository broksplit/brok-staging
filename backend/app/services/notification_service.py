"""Servizio creazione notifiche."""

from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Notification, Project, TeamMember, User


async def notify_user(
    db: AsyncSession,
    user_id: UUID,
    notification_type: str,
    title: str,
    body: str | None = None,
    link: str | None = None,
    project_id: UUID | None = None,
    data: dict | None = None,
) -> Notification:
    """Crea una notifica per un utente."""
    n = Notification(
        user_id=user_id,
        type=notification_type,
        title=title,
        body=body,
        link=link,
        related_project_id=project_id,
        data=data,
    )
    db.add(n)
    await db.flush()
    return n


async def notify_project_team(
    db: AsyncSession,
    project: Project,
    notification_type: str,
    title: str,
    body: str | None = None,
    link: str | None = None,
    exclude_user_id: UUID | None = None,
) -> list[Notification]:
    """Notifica tutti i membri del team (con user_id). exclude_user_id = capofila se non deve ricevere."""
    link = link or f"/projects/{project.id}"
    notifications = []
    for m in project.team_members or []:
        if getattr(m, "membership_status", "active") == "removed":
            continue
        if not m.user_id or m.user_id == exclude_user_id:
            continue
        n = await notify_user(db, m.user_id, notification_type, title, body, link, project.id)
        notifications.append(n)
    return notifications


async def notify_project_paid(db: AsyncSession, project: Project) -> list[Notification]:
    """Notifica tutti i membri che il progetto è stato pagato."""
    amount_str = f"€{float(project.total_amount):,.2f}".replace(",", ".")
    return await notify_project_team(
        db,
        project,
        "project_paid",
        f"Progetto pagato: {project.title}",
        f"Il cliente ha pagato {amount_str}. La tua quota è stata trasferita sul tuo account Stripe.",
    )


async def notify_project_cancelled(db: AsyncSession, project: Project) -> list[Notification]:
    """Notifica i collaboratori che il progetto è stato annullato."""
    return await notify_project_team(
        db,
        project,
        "project_cancelled",
        f"Progetto annullato: {project.title}",
        "Il capofila ha annullato il progetto. Il link di pagamento non è più attivo.",
    )


async def notify_payment_link_ready(
    db: AsyncSession,
    project: Project,
) -> list[Notification]:
    """Notifica i collaboratori che il link di pagamento è pronto."""
    return await notify_project_team(
        db,
        project,
        "payment_link_ready",
        f"Link pronto: {project.title}",
        "Il capofila ha generato il link di pagamento. In attesa che il cliente paghi.",
        exclude_user_id=project.lead_id,
    )


async def notify_added_to_team(
    db: AsyncSession,
    user_id: UUID,
    project: Project,
) -> Notification:
    """Notifica un utente che è stato aggiunto al team."""
    return await notify_user(
        db,
        user_id,
        "added_to_team",
        f"Aggiunto al progetto: {project.title}",
        f"Sei stato aggiunto come collaboratore al progetto per €{float(project.total_amount):,.2f}.",
        f"/projects/{project.id}",
        project.id,
    )
