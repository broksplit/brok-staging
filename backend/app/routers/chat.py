"""Router chat tra professionisti."""

from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models import Message, User
from app.routers.dependencies import get_current_user
from app.schemas.chat import MessageCreate, MessageResponse

router = APIRouter()


@router.get("/conversations")
async def list_conversations(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Lista conversazioni (altri utenti con cui hai messaggi)."""
    subq = (
        select(Message)
        .where(
            or_(
                Message.sender_id == user.id,
                Message.recipient_id == user.id,
            )
        )
        .order_by(desc(Message.created_at))
        .distinct(Message.sender_id, Message.recipient_id)
    )
    # Query semplificata: prendi tutti i messaggi, raggruppa per conversazione
    stmt = (
        select(Message)
        .where(
            or_(
                Message.sender_id == user.id,
                Message.recipient_id == user.id,
            )
        )
        .order_by(desc(Message.created_at))
    )
    result = await db.execute(stmt)
    messages = result.scalars().all()

    # Raggruppa per other_user
    seen: set[UUID] = set()
    conversations: list[dict] = []
    for m in messages:
        other_id = m.recipient_id if m.sender_id == user.id else m.sender_id
        if other_id in seen:
            continue
        seen.add(other_id)

        # Carica nome altro utente
        other_res = await db.execute(select(User).where(User.id == other_id))
        other_user = other_res.scalar_one_or_none()
        other_name = other_user.full_name if other_user else "Utente"

        # Ultimo messaggio e conteggio non letti (solo in questa conversazione)
        last_msg = m
        unread = sum(
            1
            for msg in messages
            if msg.recipient_id == user.id
            and msg.sender_id == other_id
            and msg.read_at is None
        )

        conversations.append(
            {
                "other_user_id": str(other_id),
                "other_user_name": other_name,
                "last_message": last_msg.content[:80] + ("..." if len(last_msg.content) > 80 else ""),
                "last_message_at": last_msg.created_at.isoformat() if last_msg.created_at else None,
                "unread_count": unread,
            }
        )

    return conversations


@router.get("/messages", response_model=list[MessageResponse])
async def get_messages(
    other_user_id: UUID = Query(...),
    limit: int = Query(50, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Messaggi tra l'utente corrente e other_user_id."""
    stmt = (
        select(Message)
        .where(
            or_(
                (Message.sender_id == user.id) & (Message.recipient_id == other_user_id),
                (Message.sender_id == other_user_id) & (Message.recipient_id == user.id),
            )
        )
        .order_by(Message.created_at)
        .limit(limit)
    )
    result = await db.execute(stmt)
    messages = result.scalars().all()

    # Segna come letti i messaggi ricevuti
    now = datetime.now(timezone.utc)
    for m in messages:
        if m.recipient_id == user.id and m.read_at is None:
            m.read_at = now
    await db.commit()

    return [
        MessageResponse(
            id=m.id,
            sender_id=m.sender_id,
            recipient_id=m.recipient_id,
            content=m.content,
            project_id=m.project_id,
            created_at=m.created_at,
            read_at=m.read_at,
        )
        for m in messages
    ]


@router.post("/messages", response_model=MessageResponse)
async def send_message(
    body: MessageCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Invia un messaggio."""
    if body.recipient_id == user.id:
        raise HTTPException(status_code=400, detail="Non puoi inviare messaggi a te stesso")

    recipient_res = await db.execute(select(User).where(User.id == body.recipient_id))
    if not recipient_res.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Destinatario non trovato")

    message = Message(
        sender_id=user.id,
        recipient_id=body.recipient_id,
        content=body.content.strip(),
        project_id=body.project_id,
    )
    db.add(message)
    await db.commit()
    await db.refresh(message)

    return MessageResponse(
        id=message.id,
        sender_id=message.sender_id,
        recipient_id=message.recipient_id,
        content=message.content,
        project_id=message.project_id,
        created_at=message.created_at,
        read_at=message.read_at,
    )
