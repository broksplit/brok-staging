# brøk MVP

Piattaforma SaaS per il lavoro collaborativo tra liberi professionisti italiani. Gestisce split pagamenti e fee con Stripe Connect.

## Stack

- **Frontend**: React 18 + Vite + TypeScript + Tailwind CSS
- **Backend**: Python 3.11 + FastAPI + SQLAlchemy (async) + Alembic
- **Database**: PostgreSQL
- **Pagamenti**: Stripe Connect + Stripe Checkout

## Avvio unico (Docker: DB + backend + frontend)

Dalla root del progetto:

```bash
docker compose up -d --build
```

- **App**: http://localhost:5173 (nginx + build statico; le API passano da `/api` al backend)
- **API diretta** (es. Swagger): http://localhost:8000/docs
- **Postgres** (host): `localhost:15432` · user `brok` · password `brok_dev` · DB `brok`

Crea un file `.env` nella root (accanto a `docker-compose.yml`) con almeno `JWT_SECRET` e le chiavi Stripe se servono:

```
JWT_SECRET=una-chiave-lunga
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

Per fermare tutto: `docker compose down`

---

## Setup rapido

### 1. Database (Docker)

```bash
docker-compose up -d db
```

### 2. Backend

```bash
cd backend
cp .env.example .env
# Modifica .env con le tue chiavi Stripe e JWT_SECRET
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

### 4. Variabili d'ambiente (backend `.env`)

```
DATABASE_URL=postgresql+asyncpg://brok:brok_dev@localhost:5432/brok
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
JWT_SECRET=your-super-secret-key
FRONTEND_URL=http://localhost:5173
```

### 5. Webhook Stripe (per test locali)

```bash
stripe listen --forward-to localhost:8000/webhooks/stripe
```

## Carte test Stripe

- Carta: `4242 4242 4242 4242`
- SEPA: `DE89370400440532013000`

## Struttura

```
brok/
├── backend/        # FastAPI + SQLAlchemy
├── frontend/       # React + Vite
└── docker-compose.yml
```
