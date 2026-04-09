"""App principale FastAPI brøk."""

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.database import engine, Base
from app.routers import auth, users, projects, payments, stripe_webhooks, stripe_router, profile, search, geo, chat, notifications, team_invitations, documents, timeline


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Lifecycle: crea tabelle all'avvio (per dev; in prod usa Alembic)."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    await engine.dispose()


app = FastAPI(
    title="brøk",
    description="Piattaforma SaaS per lavoro collaborativo tra liberi professionisti italiani",
    version="0.1.0",
    lifespan=lifespan,
)

settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        settings.frontend_url,
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/auth", tags=["auth"])
app.include_router(users.router, prefix="/users", tags=["users"])
app.include_router(profile.router, prefix="/profile", tags=["profile"])
app.include_router(search.router, prefix="/search", tags=["search"])
app.include_router(geo.router, prefix="/geo", tags=["geo"])
app.include_router(projects.router, prefix="/projects", tags=["projects"])
app.include_router(payments.router, prefix="/projects", tags=["payments"])
app.include_router(stripe_webhooks.router, prefix="/webhooks", tags=["webhooks"])
app.include_router(stripe_router.router, prefix="/stripe", tags=["stripe"])
app.include_router(chat.router, prefix="/chat", tags=["chat"])
app.include_router(notifications.router, prefix="/notifications", tags=["notifications"])
app.include_router(team_invitations.router, prefix="/invitations", tags=["invitations"])
app.include_router(documents.router, prefix="/projects", tags=["documents"])
app.include_router(timeline.router, prefix="/projects", tags=["timeline"])

# Solo avatar pubblici via URL; i documenti progetto sono serviti solo da endpoint autenticati
uploads_dir = os.path.join(os.path.dirname(__file__), "..", "uploads")
avatars_dir = os.path.join(uploads_dir, "avatars")
os.makedirs(avatars_dir, exist_ok=True)
os.makedirs(os.path.join(uploads_dir, "documents"), exist_ok=True)
app.mount("/uploads/avatars", StaticFiles(directory=avatars_dir), name="uploads_avatars")


@app.get("/")
async def root():
    """Health check."""
    return {"status": "ok", "service": "brøk"}
