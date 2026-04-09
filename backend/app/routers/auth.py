"""Router autenticazione."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db
from app.models import User
from app.routers.dependencies import get_current_user
from app.schemas.auth import (
    LoginRequest,
    RefreshRequest,
    RegisterForTeamRequest,
    RegisterForTeamResponse,
    RegisterRequest,
    TokenResponse,
    UpdateMeRequest,
    UserResponse,
)
from app.utils.auth import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_password_hash,
    verify_password,
)

router = APIRouter()
settings = get_settings()


@router.post("/register", response_model=TokenResponse)
async def register(
    body: RegisterRequest,
    db: AsyncSession = Depends(get_db),
):
    """Registra nuovo utente."""
    result = await db.execute(select(User).where(User.email == body.email))
    if result.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email già registrata",
        )
    user = User(
        email=body.email,
        password_hash=get_password_hash(body.password),
        full_name=body.full_name,
        profession_type=body.profession_type,
        skills=",".join(body.skills),
        location_city=body.location_city,
        location_region=body.location_region,
        location_country=body.location_country,
    )
    db.add(user)
    await db.flush()
    await db.refresh(user)

    access = create_access_token(user.id)
    refresh = create_refresh_token(user.id)

    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in=30 * 60,
    )


@router.post("/register-for-team", response_model=RegisterForTeamResponse)
async def register_for_team(
    body: RegisterForTeamRequest,
    db: AsyncSession = Depends(get_db),
    _caller: User = Depends(get_current_user),
):
    """Registra un nuovo utente per aggiungerlo al team (Split Veloce).
    Richiede autenticazione: solo un utente loggato può registrare collaboratori.
    Non restituisce token — il nuovo utente dovrà fare login autonomamente.
    """
    result = await db.execute(select(User).where(User.email == body.email))
    existing = result.scalar_one_or_none()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email già registrata",
        )
    user = User(
        email=body.email,
        password_hash=get_password_hash(body.password),
        full_name=body.full_name,
    )
    db.add(user)
    await db.flush()
    await db.refresh(user)
    await db.commit()

    return RegisterForTeamResponse(
        id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        stripe_account_status=user.stripe_account_status or "pending",
    )


@router.post("/login", response_model=TokenResponse)
async def login(
    body: LoginRequest,
    db: AsyncSession = Depends(get_db),
):
    """Login con email e password."""
    result = await db.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email o password errati",
        )

    access = create_access_token(user.id)
    refresh = create_refresh_token(user.id)

    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in=30 * 60,
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(body: RefreshRequest):
    """Rinnova access token con refresh token."""
    payload = decode_token(body.refresh_token)
    if not payload or payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token non valido o scaduto",
        )
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token non valido",
        )

    access = create_access_token(user_id)
    refresh = create_refresh_token(user_id)

    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in=settings.access_token_expire_minutes * 60,
    )


@router.patch("/me", response_model=UserResponse)
async def update_me(
    body: UpdateMeRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Aggiorna nome utente corrente."""
    if body.full_name is not None:
        result = await db.execute(select(User).where(User.id == user.id))
        user_row = result.scalar_one()
        user_row.full_name = body.full_name.strip()
        await db.flush()
        await db.refresh(user_row)
        user = user_row
    skills = [s.strip() for s in (user.skills or "").split(",") if s.strip()]
    return UserResponse(
        id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        profession_type=user.profession_type,
        skills=skills,
        location_city=user.location_city,
        location_region=user.location_region,
        location_country=user.location_country,
        stripe_account_id=user.stripe_account_id,
        stripe_account_status=user.stripe_account_status,
        vat_number=user.vat_number,
        is_forfettario=user.is_forfettario,
    )


@router.get("/me", response_model=UserResponse)
async def get_me(user: User = Depends(get_current_user)):
    """Profilo utente corrente."""
    skills = [s.strip() for s in (user.skills or "").split(",") if s.strip()]
    return UserResponse(
        id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        profession_type=user.profession_type,
        skills=skills,
        location_city=user.location_city,
        location_region=user.location_region,
        location_country=user.location_country,
        stripe_account_id=user.stripe_account_id,
        stripe_account_status=user.stripe_account_status,
        vat_number=user.vat_number,
        is_forfettario=user.is_forfettario,
    )
