# brøk — Documento Tecnico per Developer

> Piattaforma SaaS per split payment automatico tra freelance italiani in regime forfettario.  
> brokpay.com

**Ultimo aggiornamento:** 2026-04-02 (documenti, timeline, inviti, express mode)

Questo documento descrive l'architettura, i flussi, le logiche e le scelte implementative per consentire la ricostruzione e l'evoluzione dell'app da MVP a produzione.

**Manutenzione:** Questo file va tenuto aggiornato con ogni progresso significativo (nuovi endpoint, componenti, flussi, refactoring). In fase di sviluppo, aggiornare sezioni rilevanti e la data sopra.

---

## Indice

1. [Panoramica del progetto](#1-panoramica-del-progetto)
2. [Backend — Architettura e componenti](#2-backend--architettura-e-componenti)
3. [Flussi principali](#3-flussi-principali)
4. [Frontend — Struttura e componenti](#4-frontend--struttura-e-componenti)
5. [Database e migrazioni](#5-database-e-migrazioni)
6. [Docker e ambiente](#6-docker-e-ambiente)
7. [Da MVP a produzione](#7-da-mvp-a-produzione)
8. [Diagrammi di flusso](#8-diagrammi-di-flusso-testuale)
9. [Riferimenti file chiave](#9-riferimenti-file-chiave)

---

## 1. Panoramica del progetto

### 1.1 Stack tecnico

| Layer      | Tecnologia                          |
|------------|--------------------------------------|
| Frontend   | React 19, Vite 8, TypeScript 5.9, Tailwind CSS 3 |
| Backend    | Python 3.11+, FastAPI                |
| Database   | PostgreSQL 15                        |
| Pagamenti  | Stripe Connect (Express)             |
| Auth       | JWT (access + refresh token)         |
| Mappe      | Leaflet + React-Leaflet (frontend)   |
| Documenti  | react-pdf, mammoth (Word), xlsx, dxf-parser (CAD) |
| Icone      | Lucide React                         |
| Email      | Modulo debug (dev); integrabile SMTP/Resend (prod) |

### 1.2 Struttura directory

```
brok/
├── frontend/
│   ├── src/
│   │   ├── components/         # Componenti riutilizzabili
│   │   │   ├── dashboard/      # Widget dashboard (KPI, activity, chats)
│   │   │   ├── documents/      # Upload, preview, card documenti
│   │   │   ├── timeline/       # Timeline, milestone, audit
│   │   │   └── TeamBuilder/    # Team composition + search
│   │   ├── pages/              # Pagine/route
│   │   ├── services/           # Chiamate API (api.ts)
│   │   ├── types/              # TypeScript interfaces
│   │   ├── lib/                # Utilità (brokFee, ecc.)
│   │   ├── utils/              # Fix e helper
│   │   └── constants/          # Macro categorie posizioni
│   └── index.html, vite.config.ts, tailwind.config.js
├── backend/
│   └── app/
│       ├── routers/            # Endpoint API
│       ├── models/             # Modelli SQLAlchemy
│       ├── schemas/            # Pydantic request/response
│       ├── services/           # Logica business
│       ├── constants/          # Catalogo skills
│       ├── utils/              # Auth, ecc.
│       └── config.py
├── alembic/                    # Migrazioni DB (001–013)
├── scripts/                    # Seed script per dev/test
├── docker-compose.yml          # PostgreSQL + backend + frontend
└── docs/
    ├── TECHNICAL_OVERVIEW.md   # Questo documento
    └── FEATURES.md             # Catalogo funzionalità e logiche
```

---

## 2. Backend — Architettura e componenti

### 2.1 Configurazione (`config.py`)

Variabili d'ambiente (con `.env`):

| Variabile               | Default                    | Descrizione                          |
|-------------------------|----------------------------|--------------------------------------|
| `DATABASE_URL`          | `postgresql+asyncpg://...`  | URL connessione PostgreSQL           |
| `STRIPE_SECRET_KEY`     | `None`                     | Chiave segreta Stripe                 |
| `STRIPE_PUBLISHABLE_KEY`| `None`                     | Chiave pubblica (frontend)            |
| `STRIPE_WEBHOOK_SECRET` | `None`                     | Segreto webhook Stripe                |
| `JWT_SECRET`            | `change-me-in-production`  | Chiave firma JWT                      |
| `JWT_ALGORITHM`         | `HS256`                    | Algoritmo JWT                         |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `30`               | Scadenza access token                 |
| `REFRESH_TOKEN_EXPIRE_DAYS`   | `7`                | Scadenza refresh token                |
| `FRONTEND_URL`          | `http://localhost:5173`    | URL frontend (CORS, redirect)         |

### 2.2 Modelli database

#### User
- `id`, `email`, `password_hash`, `full_name`
- `profession_type`, `skills` (testo CSV)
- `location_city`, `location_region`, `location_country`
- `stripe_account_id`, `stripe_account_status` (pending|active)
- `vat_number`, `is_forfettario`, `created_at`

Relazioni: `projects_as_lead`, `team_memberships`, `professional_profile`, `notifications`, `invitations_sent`, `invitations_received`, `uploaded_documents`, `timeline_events_authored`, `milestones_created`

#### Project
- `id`, `title`, `description`, `lead_id` (FK User)
- `total_amount` (Numeric), `status` (draft|active|paid|cancelled|failed)
- `is_express` (Boolean) — flag per progetti "Split Veloce"
- `stripe_payment_intent_id`, `stripe_checkout_session_id`, `payment_link`
- `client_name`, `client_email`, `created_at`, `updated_at`

Relazioni: `lead`, `team_members`, `payments`, `messages`, `team_invitations`, `documents`, `timeline_events`, `milestones`, `position_slots`

#### TeamMember
- `id`, `project_id`, `user_id` (nullable se invitato)
- `percentage`, `amount`, `role`, `status`
- `stripe_transfer_id` — ID Transfer Stripe quando pagato
- `invited_email` — se membro non ancora registrato
- `invitation_id` (FK TeamInvitation) — riferimento all'invito accettato
- `membership_status` (active, default) — stato della membership

#### Payment
- Traccia pagamento: `total_amount`, `brok_fee`, `stripe_fee`, `net_amount`, `status`, `stripe_event_id`, `paid_at`

#### ProfessionalProfile
- Profilo pubblico professionista: `bio`, `hourly_rate`, `city`, `latitude`, `longitude`, `search_radius_km`
- `profile_slug` (URL-friendly), `avatar_url`, `portfolio_url`, `linkedin_url`
- `is_available`, `tax_regime`, `ateco_code`, ecc.

#### ProfessionalSkill
- `profile_id`, `category`, `subcategory`, `skill`
- `skill_type` (competenza_tecnica, software, specializzazione)
- `self_rating` (1–5 stelle)

#### Message (Chat)
- `sender_id`, `recipient_id`, `content`, `project_id`, `read_at`

#### Notification
- `user_id`, `type`, `title`, `body`, `link`, `related_project_id`, `read_at`, `created_at`
- Tipi: `project_paid`, `project_cancelled`, `added_to_team`, `payment_link_ready`, `invitation_received`, `invitation_accepted`, `invitation_declined`, `invitation_countered`, `invitation_expired`, `invitation_superseded`, `counter_accepted`

#### TeamInvitation
- `id`, `project_id`, `invited_user_id`, `chief_id`
- `position_slot_id` (FK, nullable) — posizione a cui è legato l'invito
- `proposed_percentage`, `proposed_amount`, `role`, `message`
- `status` (pending|accepted|declined|countered|expired)
- `counter_percentage`, `response_message`, `responded_at`
- `expires_at`, `created_at`

Relazioni: `project`, `invited_user`, `chief`, `position_slot`, `accepted_members`

#### ProjectPositionSlot
- `id`, `project_id`, `macro_category`, `specific_role`
- `percentage` (quota riservata), `status` (open|filled), `sort_order`
- `created_at`

Relazioni: `project`, `invitations`

#### ProjectDocument
- `id`, `project_id`, `uploaded_by` (FK User)
- `filename`, `stored_filename`, `file_size` (BigInteger), `mime_type`
- `file_category` (contratto|brief|consegna|fattura|immagine|cad|altro)
- `display_name`, `description`, `visible_to` (team|chief_only)
- `created_at`

Relazioni: `project`, `uploader`

#### ProjectMilestone
- `id`, `project_id`, `created_by` (FK User)
- `title`, `description`, `due_date`
- `is_completed`, `completed_at`, `completed_by` (FK User)
- `position`, `created_at`, `updated_at`

Relazioni: `project`, `author`, `completer`

#### ProjectTimelineEvent
- `id`, `project_id`, `event_type`, `title`, `description`
- `actor_id` (FK User), `event_metadata` (JSONB), `created_at`
- Tipi evento: `project_created`, `project_updated`, `project_cancelled`, `member_invited`, `member_accepted`, `member_declined`, `member_countered`, `member_removed`, `position_slot_created`, `position_slot_removed`, `document_uploaded`, `document_deleted`, `milestone_added`, `milestone_edited`, `milestone_completed`

Relazioni: `project`, `actor`

### 2.3 Router e API

| Prefisso | Router            | Funzione                                   |
|----------|-------------------|--------------------------------------------|
| `/auth`  | auth              | register, login, refresh, me, PATCH me     |
| `/users` | users             | search (team builder), stripe-connect-link |
| `/profile` | profile         | CRUD profilo + skills + avatar             |
| `/search` | search           | professionals (POST), filters, suggestions |
| `/geo`   | geo               | autocomplete, reverse geocoding            |
| `/projects` | projects       | CRUD progetti, membri, fee-breakdown, position-slots, invitations, cancel, duplicate, promote |
| `/projects` | payments       | POST payment-link                          |
| `/projects` | documents      | upload, list, download, preview, patch, delete documenti |
| `/projects` | timeline       | GET timeline unificata, CRUD milestones    |
| `/webhooks` | stripe_webhooks | POST stripe (webhook)                      |
| `/stripe` | stripe_router    | onboarding-link, sync-account              |
| `/chat`  | chat              | conversations, messages                    |
| `/notifications` | notifications | list, unread-count, PATCH read, read-all  |
| `/invitations` | team_invitations | received, pending-count, accept, decline, counter, accept-counter |

### 2.4 Servizi (services/)

| Servizio | File | Responsabilità |
|----------|------|----------------|
| Stripe | `stripe_service.py` | Creazione account Connect, sessioni Checkout, transfer |
| Pagamenti | `payment_service.py` | Calcolo fee (brøk + Stripe), breakdown per membro |
| Email | `email_service.py` | Invio email (dev: log; prod: SMTP). Template invito |
| Notifiche | `notification_service.py` | Creazione notifiche in-app con tipo e dati |
| Inviti | `invitation_service.py` | Scadenza inviti, quota management, slot filling, invalidazione link |
| Geocoding | `geocoding_service.py` | Autocomplete e reverse geocoding città |
| Documenti | `document_service.py` | Upload file (50MB max), MIME sniffing, storage su disco |
| Timeline | `timeline_service.py` | Registrazione eventi automatici (log_event, emit_timeline_event) |

---

## 3. Flussi principali

### 3.1 Autenticazione (JWT)

**Access token**: 30 min, tipo `access`, claim `sub` = user_id  
**Refresh token**: 7 giorni, tipo `refresh`

Flusso:
1. `POST /auth/login` o `/register` → ritorna `access_token` + `refresh_token`
2. Frontend salva in `localStorage` e invia `Authorization: Bearer <token>` su ogni richiesta
3. Se 401, frontend prova `POST /auth/refresh` con `refresh_token`, aggiorna i token e ritenta la richiesta
4. `get_current_user` (dependencies) decodifica JWT, carica User da DB, verifica `type == "access"`

### 3.2 Stripe Connect onboarding

1. Utente clicca "Connetti Stripe"
2. `GET /stripe/onboarding-link`:
   - Se `stripe_account_id` assente: `stripe.Account.create` (Express, country=IT)
   - Salva `stripe_account_id` su User
   - Crea `AccountLink` (return_url, refresh_url)
3. Redirect a Stripe → onboarding → return a `/stripe/callback`
4. `POST /stripe/sync-account` verifica `charges_enabled` e `payouts_enabled` → `stripe_account_status = "active"`

Webhook `account.updated` aggiorna lo status lato server.

### 3.3 Flusso progetto completo e split payment

#### Stati progetto
- **draft**: bozza, modificabile completamente
- **active**: link generato, in attesa di pagamento cliente
- **paid**: pagamento completato, split eseguito
- **cancelled**: annullato (es. da active)
- **failed**: pagamento fallito

#### Creazione e team
1. Capofila crea progetto: titolo, descrizione, importo, cliente
2. Definisce posizioni (macro_category + specific_role + percentuale)
3. Cerca professionisti e invia inviti per ogni posizione
4. Collaboratori accettano/rifiutano/contropropongono
5. Una volta team completo → Genera link di pagamento

#### Generazione link di pagamento
1. Verifica somma percentuali = 100%
2. `POST /projects/{id}/payment-link`:
   - Crea Stripe Checkout Session
   - `payment_intent_data`: `application_fee_amount` (fee brøk), `transfer_group = "project_{id}"`
   - Nessun `transfer_data` (pagamento va sulla platform)
3. Salva `payment_link` e `status = "active"`

#### Pagamento cliente
1. Cliente apre link → Stripe Checkout → paga
2. Webhook `checkout.session.completed`:
   - Carica progetto + team_members con User
   - Per ogni membro con `stripe_account_id`: calcola netto (gross - fee brøk - fee Stripe)
   - `stripe.Transfer.create` verso ogni `stripe_account_id` con `source_transaction = payment_intent_id`
   - Salva `stripe_transfer_id` e `amount` su TeamMember
   - `project.status = "paid"`, crea record `Payment`

#### Calcolo fee
- **brøk**: 1,5% < 5.000€, 1,2% 5k–50k, 1% > 50k
- **Stripe**: 1,2% lordo (indicativo, Stripe deduce a suo modo)

### 3.4 Flusso Express ("Split Veloce")

Modalità semplificata per dividere un pagamento rapidamente:

1. Utente inserisce importo totale
2. Aggiunge partecipanti:
   - **Cerca** professionisti registrati per nome
   - **Registra e aggiungi** (onboarding inline): form in-page che crea un account brøk per il non iscritto (nome, email, password) tramite `POST /auth/register-for-team`, poi lo aggiunge direttamente al team come utente registrato
3. Regola le percentuali con slider
4. Riepilogo split + dati cliente opzionali
   - Se un partecipante non ha ancora Stripe attivo, un banner avvisa che riceverà il pagamento quando completerà la configurazione
5. "Genera link": crea progetto con `is_express=true`, aggiunge membri (via `POST /projects/{id}/members` con `user_id`), genera Checkout link
6. Mostra link copiabile, redirect a Express Detail

#### Onboarding in-page per non iscritti
- `POST /auth/register-for-team`: endpoint autenticato, crea un account utente con credenziali base (nome, email, password) senza restituire token. Il nuovo utente potrà accedere autonomamente e collegare Stripe.
- `POST /projects/{id}/members` per progetti express: accetta `user_id` diverso dal capofila senza richiedere il flusso inviti (bypass della restrizione dei progetti completi).
- Indicatore Stripe: ogni partecipante mostra lo stato del collegamento Stripe (badge "Stripe da collegare" se pending).

Express Detail mostra: stato pagamento, split partecipanti, azioni (copia link, elimina, annulla, promuovi a progetto completo).

`POST /projects/{id}/promote`: converte express → progetto completo (is_express = false).

### 3.5 Sistema inviti team

Flusso completo di negoziazione tra capofila e collaboratore:

#### Creazione invito
1. Capofila definisce una posizione (macro_category + ruolo) con percentuale
2. Cerca professionista e invia invito (`POST /projects/{id}/invitations`)
3. L'invito specifica: percentuale o importo lordo, ruolo, messaggio, durata validità (1–90 giorni, default 7)
4. Il sistema verifica: quota disponibile, no duplicati, utente non già nel team

#### Risposta dell'invitato
- **Accetta** (`POST /invitations/{id}/accept`): crea TeamMember, chiude posizione, declina inviti fratelli sulla stessa posizione
- **Rifiuta** (`POST /invitations/{id}/decline`): restituisce quota al capofila, invalida eventuale link di pagamento
- **Controproposta** (`POST /invitations/{id}/counter`): propone percentuale diversa, aggiorna la quota del capofila

#### Accettazione controproposta
- Il capofila accetta (`POST /invitations/{id}/accept-counter`): crea TeamMember con la percentuale controproposta

#### Scadenza automatica
- `expire_stale_invitations()` marca `expired` gli inviti scaduti, restituisce quota al capofila, notifica il chief

#### Posizioni (ProjectPositionSlot)
- Gara al primo: più inviti possono competere per la stessa posizione
- Il primo accettato chiude la posizione → gli altri inviti vengono automaticamente declinati
- Rimozione posizione: restituisce quota al capofila, invalida inviti pendenti

### 3.6 Documenti progetto

File sharing condiviso nel team del progetto:

#### Upload
- `POST /projects/{id}/documents` (multipart/form-data)
- Limite 50MB, MIME sniffing (magic bytes + estensione)
- Formati accettati: PDF, immagini (JPEG/PNG/GIF/WEBP/SVG), Office (DOCX/XLSX/DOC/XLS), testo (TXT/CSV/MD), CAD (DXF/DWG), ZIP
- Categorie: contratto, brief, consegna, fattura, immagine, cad, altro
- Visibilità: `team` (tutti) o `chief_only` (solo capofila)

#### Storage
- File salvati in `backend/uploads/documents/{project_id}/` con UUID come nome file
- I documenti NON sono serviti via static files (accesso solo tramite endpoint autenticati)
- Gli avatar invece sono pubblici via `/uploads/avatars/`

#### Preview e download
- `GET /projects/{id}/documents/{doc_id}/download` — download binario
- `GET /projects/{id}/documents/{doc_id}/preview` — anteprima inline
- DXF servito come JSON `{format: "dxf", text: ...}` per rendering frontend
- Frontend supporta preview: PDF (react-pdf), immagini, Word (mammoth), Excel (xlsx), Markdown, DXF (dxf-parser canvas)

#### Permessi
- Upload: qualsiasi membro team
- Download/preview: team (o chief_only se visibilità ristretta)
- Delete/patch: chi ha caricato il file + capofila

### 3.7 Timeline e milestone progetto

Cronologia unificata che mescola eventi automatici e milestone manuali:

#### Eventi automatici (ProjectTimelineEvent)
Generati dal sistema ad ogni azione significativa:
- `project_created`, `project_updated`, `project_cancelled`
- `member_invited`, `member_accepted`, `member_declined`, `member_countered`, `member_removed`
- `position_slot_created`, `position_slot_removed`
- `document_uploaded`, `document_deleted`
- `milestone_added`, `milestone_edited`, `milestone_completed`

Ogni evento ha: `actor_id`, `title`, `description`, `event_metadata` (JSONB con dettagli strutturati).

#### Milestone manuali (ProjectMilestone)
- Creazione: solo capofila (`POST /projects/{id}/milestones`)
- Modifica: capofila o autore (`PATCH /projects/{id}/milestones/{id}`)
- Completamento/riapertura: `POST .../complete`, `POST .../reopen`
- Eliminazione: `DELETE` (capofila o autore)
- Campi: titolo, descrizione, data scadenza, stato completamento

#### API Timeline
- `GET /projects/{id}/timeline?filter=all|events|milestones` → lista unificata ordinata cronologicamente
- Ogni voce ha `entry_type: "event" | "milestone"` come discriminatore

### 3.8 Ricerca professionisti (Haversine + skill)

1. Frontend invia: `latitude`, `longitude`, `skills[]`, `categories[]`, `subcategories[]`, `max_distance_km`, `min_rating`, `only_available`, `name`
2. Query SQL:
   - Distanza Haversine tra coordinate ricerca e `ProfessionalProfile` (lat/lon)
   - Filtro: `haversine <= search_radius_km` e `haversine <= max_distance_km`
   - Join `ProfessionalSkill`: match su skill/category/subcategory
   - `self_rating >= min_rating`
   - `is_available = true` se richiesto
   - Filtro per nome (ILIKE)
3. Ordinamento per distanza e `skills_match_count`

### 3.9 Catalogo skill

Struttura a tre livelli: `category` → `subcategory` → `skill`.  
Esempio: Software → Frontend → React.  
Definito in `backend/app/constants/skills.py` (SKILLS_CATALOG).  
`skill_type`: `software`, `specializzazione`, `competenza_tecnica`.

### 3.10 Notifiche in-app

Tipi: `project_paid`, `project_cancelled`, `added_to_team`, `payment_link_ready`, `invitation_received`, `invitation_accepted`, `invitation_declined`, `invitation_countered`, `invitation_expired`, `invitation_superseded`, `counter_accepted`

Trigger:
- **project_paid**: webhook checkout.session.completed → notifica tutti i membri del team
- **project_cancelled**: `POST /projects/{id}/cancel` → notifica collaboratori
- **added_to_team**: `POST /projects/{id}/members` → notifica l'utente aggiunto (escluso capofila)
- **payment_link_ready**: `POST /projects/{id}/payment-link` → notifica collaboratori (escluso capofila)
- **invitation_received**: creazione invito → notifica l'invitato
- **invitation_accepted**: accettazione invito → notifica il capofila
- **invitation_declined**: rifiuto invito → notifica il capofila
- **invitation_countered**: controproposta → notifica il capofila
- **invitation_expired**: scadenza automatica → notifica il capofila
- **invitation_superseded**: posizione coperta da altro → notifica invitati declinati
- **counter_accepted**: capofila accetta controproposta → notifica l'invitato

### 3.11 Email (dev mode)

`email_service.py` fornisce:
- `send_email()`: in dev logga; in prod integrabile con SMTP
- `invitation_received_email()`: template dettagliato con quota, ruolo, scadenza
- `simple_notify_email()`: notifica generica (accettazione, rifiuto, controproposta)

### 3.12 Azioni progetto e menu contestuale

- **draft**: Modifica, Gestisci team, Genera link (se 100%), Duplica, Elimina
- **active**: Copia link, Invia al cliente, Visualizza link, Modifica dettagli, Duplica, Annulla progetto
- **paid**: Scarica riepilogo (placeholder), Duplica, Dettaglio
- **cancelled**: Duplica, Elimina

Backend: `DELETE /projects/{id}` (solo draft/cancelled), `POST /projects/{id}/cancel`, `POST /projects/{id}/duplicate`, `POST /projects/{id}/promote`

---

## 4. Frontend — Struttura e componenti

### 4.1 Routing (`App.tsx`)

- `/login`, `/register` — pubblici (PublicOnlyRoute: redirect a dashboard se loggato)
- `/` — protetto (ProtectedRoute)
- `/onboarding` — gate se profilo incompleto
- `/stripe/callback`, `/stripe/refresh` — callback Stripe Connect
- `/dashboard` — dashboard principale
- `/express/new` — creazione split veloce
- `/express/:id` — dettaglio split express
- `/projects/new`, `/projects/:id`, `/projects/:id/edit` — flusso progetto completo
- `/profile` — profilo utente privato
- `/search` — ricerca professionisti
- `/chat` — messaggistica
- `/invitations` — lista inviti ricevuti
- `/profile/:slug` — profilo pubblico (senza auth)
- `/payment-success` — ritorno da Stripe Checkout

Express routes: skip onboarding (skills non necessarie per split veloce).

### 4.2 Componenti principali

| Componente             | Uso                                                         |
|------------------------|-------------------------------------------------------------|
| AppLayout              | Sidebar + mobile tabs, logo, user menu, Stripe connect      |
| Logo                   | Brand brøk                                                  |
| SearchBar              | Barra ricerca globale                                       |
| NotificationBell       | Campanella notifiche, dropdown, marca lette                  |
| ConfirmModal           | Modal conferma (elimina, annulla, ecc.)                      |

#### Dashboard
| Componente             | Uso                                                         |
|------------------------|-------------------------------------------------------------|
| DashboardHeroKPI       | KPI principali (totale incassato, progetti attivi, ecc.)    |
| QuickActionsRow        | Azioni rapide (nuovo progetto, split veloce, cerca)         |
| PendingInvitesSection  | Inviti in sospeso con azioni rapide accept/decline          |
| RecentActivityFeed     | Feed notifiche recenti                                      |
| UnreadChatsPreview     | Preview chat non lette                                       |

#### Progetti
| Componente             | Uso                                                         |
|------------------------|-------------------------------------------------------------|
| ProjectSplitCard       | Card progetto con menu ··· e azioni                         |
| ProjectActionsMenu     | Dropdown azioni per status                                  |
| SplitCalculator        | Calcolatore split percentuali                               |

#### Team Builder
| Componente             | Uso                                                         |
|------------------------|-------------------------------------------------------------|
| TeamBuilder (index)    | Composizione team (capofila + posizioni + inviti)           |
| ProfessionalSearchPanel| Ricerca professionisti per invitare                         |
| ProfessionalResultCard | Card risultato ricerca in team builder                      |
| ProfessionalPreviewDrawer | Drawer anteprima profilo professionista                  |
| TeamCompositionPanel   | Pannello composizione team con percentuali                  |
| TeamMemberCard         | Card membro team con stato e azioni                        |

#### Profilo e Geo
| Componente             | Uso                                                         |
|------------------------|-------------------------------------------------------------|
| ProfessionalCard       | Card professionista in ricerca                               |
| ProfileSkillEditor     | Editor skill a 3 livelli                                    |
| SkillFilterPanel       | Filtri skill nella ricerca                                  |
| GeoProfileEditor       | Selezione città, raggio, mappa Leaflet per profilo         |
| GeoFilter              | Filtro geografico per ricerca                               |
| StarRating             | Rating a stelle (1–5)                                       |
| InviteOfferDurationSelect | Selezione durata validità offerta                        |
| PaymentLink            | Mostra/copia link pagamento                                 |
| ReceiptPreview         | Anteprima split e fee                                       |

#### Documenti
| Componente             | Uso                                                         |
|------------------------|-------------------------------------------------------------|
| ProjectDocumentsTab    | Tab documenti nel dettaglio progetto                        |
| DocumentCard           | Card documento con azioni (download, preview, delete)       |
| DocumentUploadModal    | Modal upload con categoria, descrizione, visibilità         |
| DocumentPreviewModal   | Modal preview (PDF, immagini, Word, Excel, MD, DXF)        |
| DxfViewer              | Rendering file DXF su canvas 2D                            |

#### Timeline
| Componente             | Uso                                                         |
|------------------------|-------------------------------------------------------------|
| ProjectTimeline        | Timeline unificata eventi + milestone                       |
| ProjectAudit           | Vista audit degli eventi                                     |
| AddMilestoneModal      | Modal creazione milestone                                   |
| TimelineEventEntry     | Voce singola: evento automatico                             |
| TimelineMilestoneEntry | Voce singola: milestone manuale                             |
| TimelineDateSeparator  | Separatore per data nella timeline                          |
| eventColors            | Mappa colori per tipo evento                                |

### 4.3 Pagine

| Pagina        | Descrizione                                                  |
|---------------|--------------------------------------------------------------|
| Dashboard     | Hero KPI, azioni rapide, inviti pendenti, attività recente, progetti, chat non lette |
| ExpressNew    | Wizard split veloce (2 step: importo+partecipanti → riepilogo) |
| ExpressDetail | Dettaglio split express con azioni (copia link, elimina, annulla, promuovi) |
| NewProject    | Form nuovo progetto + TeamBuilder + posizioni + inviti       |
| EditProject   | Form modifica (draft: tutto; active: titolo, desc, cliente)   |
| ProjectDetail | Dettaglio progetto, team, inviti, documenti, timeline, link pagamento |
| SearchProfessionals | Ricerca geografica + filtri skill                        |
| Profile       | Profilo utente, avatar, skills, Stripe                        |
| PublicProfile | Profilo pubblico per slug                                    |
| Onboarding    | Wizard iniziale (bio, skills, Stripe)                        |
| Chat          | Lista conversazioni, messaggi                                |
| Invitations   | Lista inviti ricevuti con azioni (accetta, rifiuta, controproponi) |
| PaymentSuccess| Redirect post-checkout                                       |
| StripeCallback| Callback post-onboarding Stripe                             |
| StripeRefresh | Refresh link Stripe                                          |

### 4.4 API client (`services/api.ts`)

- Base: `VITE_API_URL` o `/api`
- Header `Authorization: Bearer <token>`
- Refresh automatico su 401 (tryRefreshAccessToken)
- `formatApiError()`: estrae messaggi utili da risposte FastAPI/Pydantic (422, 400, ecc.)

Funzioni principali:
- **Auth**: `login`, `register`, `getMe`, `updateMe`, `uploadAvatar`
- **Stripe**: `getStripeConnectLink`, `getStripeOnboardingLink`, `syncStripeAccount`
- **Profilo**: `getMyProfile`, `getMyProfileOrNull`, `updateMyProfile`, `updateMyProfileSkills`, `getProfileBySlug`
- **Progetti**: `listProjects`, `getProject`, `createProject`, `updateProject`, `deleteProject`, `cancelProject`, `duplicateProject`, `promoteProject`
- **Team**: `addTeamMember`, `updateTeamMember`, `removeTeamMember`
- **Posizioni**: `createPositionSlot`
- **Inviti (capofila)**: `createProjectInvitation`, `revokeProjectInvitation`, `acceptCounterInvitation`
- **Inviti (invitato)**: `listReceivedInvitations`, `getPendingInvitationsCount`, `acceptInvitation`, `declineInvitation`, `counterInvitation`
- **Fee**: `getFeeBreakdown`, `createPaymentLink`
- **Ricerca**: `searchProfessionals`, `searchProfessionalsForTeam`, `getSearchFilters`, `searchSuggestions`
- **Geo**: `geoAutocomplete`, `geoReverse`, `geocodeCity`
- **Documenti**: `listProjectDocuments`, `uploadProjectDocumentWithProgress`, `downloadProjectDocument`, `fetchDocumentPreview`, `patchProjectDocument`, `deleteProjectDocument`
- **Timeline**: `listProjectTimeline`, `createProjectMilestone`, `patchProjectMilestone`, `completeProjectMilestone`, `reopenProjectMilestone`, `deleteProjectMilestone`
- **Chat**: `listChatConversations`, `getChatMessages`, `sendChatMessage`
- **Notifiche**: `listNotifications`, `getUnreadCount`, `markNotificationRead`, `markAllNotificationsRead`

Upload documenti utilizza `XMLHttpRequest` con `onprogress` per mostrare percentuale upload.

### 4.5 Tema UI

- Colori: `brok` (verde #1B5E37), `brok-surface`, `brok-inverse`, `brok-muted`, `brok-mid`
- Dark green theme, glass-morphism (`glass-card`, `glass-btn`, `glass-btn-primary`)
- Font: DM Sans
- Responsive: layout mobile-first, griglia adattiva desktop

---

## 5. Database e migrazioni

- **Alembic** in `backend/alembic/`
- Versioni:
  | # | Migrazione | Descrizione |
  |---|-----------|-------------|
  | 001 | initial | users, projects, team_members, payments |
  | 002 | user_professional_fields | campi professionali su users |
  | 003 | professional_profiles_skills | profili e skill professionali |
  | 004 | professional_skills_self_rating_and_skill_type | tipo skill e rating |
  | 005 | profile_extended_fields | campi estesi profilo |
  | 006 | messages_chat | messaggistica |
  | 007 | notifications | notifiche in-app |
  | 008 | team_invitations | inviti team + position_slots |
  | 009 | project_documents | documenti allegati ai progetti |
  | 010 | project_timeline_events | eventi timeline |
  | 011 | timeline_schema_and_milestones | milestone e schema timeline |
  | 012 | project_position_slots | posizioni aperte progetto |
  | 013 | project_is_express | flag is_express su progetto |

- In dev: `Base.metadata.create_all` all'avvio
- In prod: usare `alembic upgrade head`

### Schema principale

- `users`, `projects`, `team_members`, `payments`
- `professional_profiles`, `professional_skills`
- `messages` (chat)
- `notifications`
- `team_invitations`, `project_position_slots`
- `project_documents`
- `project_timeline_events`, `project_milestones`

---

## 6. Docker e ambiente

`docker-compose.yml`:
- **db**: PostgreSQL 15, porta 15432 (host) → 5432 (container), volumi persistente
- **backend**: build da `./backend`, porta 8000, dipende da db
- **frontend**: build multi-stage (Node + nginx), porta 5173

Frontend in dev: Vite dev server con proxy `/api` → `http://localhost:8000`.  
Frontend in prod: nginx con reverse proxy `/api/` → backend, SPA `try_files`.

Variabili da `.env`: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `JWT_SECRET`, `FRONTEND_URL`

### Script di sviluppo

- `backend/scripts/seed_test_users.py` — seed utenti di test
- `backend/scripts/seed_profiles_for_test_users.py` — seed profili per utenti test
- `backend/scripts/seed_timeline_demo.py` — seed dati timeline demo

---

## 7. Da MVP a produzione

### 7.1 Sicurezza

- [ ] Cambiare `JWT_SECRET` in produzione
- [ ] HTTPS per frontend e webhook
- [ ] Rate limiting su login/register
- [ ] Validazione input su tutti gli endpoint
- [ ] Sanitizzazione output (XSS)

### 7.2 Stripe

- [ ] Usare chiavi live (non test)
- [ ] Webhook su URL pubblico con `STRIPE_WEBHOOK_SECRET`
- [ ] Idempotenza webhook (verifica `stripe_event_id` già processato)
- [ ] Fallback per membri senza Connect (accantonamento, notifica)

### 7.3 Pagamenti e split

- [ ] Gestione errori `stripe.Transfer.create` (retry, coda)
- [ ] Registrazione eventi pagamento per audit
- [ ] Riconciliazione periodica con Stripe Balance

### 7.4 UX e feature mancanti

- [ ] Scarica riepilogo PDF (split per progetto pagato)
- [x] Notifiche in-app (progetto, inviti, team)
- [x] Sistema inviti con negoziazione (accetta/rifiuta/controproposta)
- [x] Documenti progetto (upload, preview, download)
- [x] Timeline automatica + milestone manuali
- [x] Express mode ("Split Veloce")
- [ ] Notifiche email via Resend/SendGrid (attualmente solo debug log)
- [ ] Notifiche push / WebSocket per aggiornamenti real-time
- [ ] Annullamento Stripe Checkout Session quando si annulla progetto

### 7.5 Infrastruttura

- [ ] CDN per asset statici
- [ ] Database connection pooling e tuning
- [ ] Logging strutturato e monitoraggio
- [ ] Backups DB automatici

### 7.6 Compliance

- [ ] Privacy policy, termini, cookie
- [ ] GDPR: export dati, diritto all'oblio
- [ ] Conservazione documentale (fatture/ricevute)

---

## 8. Diagrammi di flusso (testuale)

### Creazione progetto completo e pagamento

```
Capofila crea progetto
    → Definisce posizioni (macro + ruolo + %)
    → Cerca professionisti
    → Invia inviti per ogni posizione
    → Collaboratore riceve notifica + email
    → Collaboratore accetta / rifiuta / contropropone
    → (Se controproposta) Capofila accetta controproposta
    → Team completo: posizioni filled
    → Genera link pagamento (se 100%)
    → status = active
Cliente apre link → Stripe Checkout → Paga
    → Webhook checkout.session.completed
    → Per ogni membro: Transfer al suo Stripe Connect
    → status = paid, Payment creato
```

### Split Veloce (Express)

```
Utente → Express New
    → Inserisce importo totale
    → Aggiunge partecipanti (cerca o manuale)
    → Regola percentuali
    → Step 2: riepilogo + dati cliente
    → "Genera link"
    → Crea progetto (is_express=true) + membri + link
    → Mostra link copiabile
```

### Flusso inviti team

```
Capofila crea posizione (slot)
    → Cerca professionista
    → Invia invito (% o € lordo, ruolo, messaggio, scadenza)
    → Invitato riceve notifica + email
    → Invitato risponde:
        ├─ Accetta → TeamMember creato, slot filled
        ├─ Rifiuta → Quota restituita al capofila
        └─ Contropropone → Nuova % proposta
            └─ Capofila accetta controproposta → TeamMember creato
    → Se scade → expired, quota restituita, notifica
    → Se posizione coperta da altro → inviti fratelli declinati
```

### Ricerca professionisti

```
Utente imposta: posizione, filtri skill, raggio max
    → POST /search/professionals
    → Haversine su professional_profiles
    → Join professional_skills
    → Ordinamento per distanza + match
```

---

## 9. Riferimenti file chiave

| Funzionalità         | File principali                                                   |
|----------------------|-------------------------------------------------------------------|
| Auth                 | `auth.py`, `utils/auth.py`, `dependencies.py`                      |
| Progetti             | `routers/projects.py`, `models/project.py`, `team_member.py`      |
| Pagamenti            | `routers/payments.py`, `stripe_webhooks.py`, `payment_service.py`  |
| Stripe Connect       | `stripe_router.py`, `stripe_webhooks.py`                          |
| Inviti team          | `routers/team_invitations.py`, `routers/projects.py` (invitations endpoint), `models/team_invitation.py`, `services/invitation_service.py` |
| Posizioni            | `models/project_position_slot.py`, `routers/projects.py` (position-slots) |
| Documenti            | `routers/documents.py`, `models/project_document.py`, `services/document_service.py` |
| Timeline             | `routers/timeline.py`, `models/project_timeline_event.py`, `models/project_milestone.py`, `services/timeline_service.py` |
| Ricerca              | `routers/search.py`, `models/professional_profile.py`             |
| Profilo              | `routers/profile.py`, `ProfileSkillEditor`, `GeoProfileEditor`   |
| Email                | `services/email_service.py`                                       |
| Notifiche            | `routers/notifications.py`, `models/notification.py`, `services/notification_service.py` |
| Frontend cards       | `ProjectSplitCard`, `ProjectActionsMenu`, `ConfirmModal`          |
| Team builder         | `TeamBuilder/`, `NewProject`, `EditProject`                       |
| Dashboard            | `dashboard/DashboardHeroKPI`, `QuickActionsRow`, `RecentActivityFeed`, `UnreadChatsPreview`, `PendingInvitesSection` |
| Express              | `pages/ExpressNew.tsx`, `pages/ExpressDetail.tsx`                 |
| Doc preview FE       | `documents/DocumentPreviewModal`, `DxfViewer`                     |
| Timeline FE          | `timeline/ProjectTimeline`, `ProjectAudit`, `AddMilestoneModal`   |

---

## 10. Changelog

| Data       | Modifiche                                                                 |
|------------|----------------------------------------------------------------------------|
| 2025-03-21 | Documento iniziale: auth, progetti, split payment, Stripe, ricerca, profilo, azioni progetto, edit, duplica, cancel |
| 2025-03-21 | Notifiche in-app: modello Notification, endpoint GET/PATCH, campanella in AppLayout, trigger su project_paid, project_cancelled, added_to_team, payment_link_ready |
| 2026-04-02 | Sistema inviti team: modello TeamInvitation, flusso accept/decline/counter/expire, notifiche per ogni fase, email template |
| 2026-04-02 | Posizioni progetto: modello ProjectPositionSlot, gara al primo, macro categorie professionali |
| 2026-04-02 | Documenti progetto: upload 50MB, MIME sniffing, categorie, visibilità, preview (PDF/immagini/Word/Excel/MD/DXF), download autenticato |
| 2026-04-02 | Timeline e milestone: eventi automatici su ogni azione, milestone manuali con completamento, timeline unificata |
| 2026-04-02 | Express mode ("Split Veloce"): wizard 2-step, creazione rapida progetto + link, Express Detail, promozione a progetto completo |
| 2026-04-02 | Dashboard ridisegnata: Hero KPI, Quick Actions, Pending Invites, Activity Feed, Unread Chats |
| 2026-04-02 | Aggiornato stack: React 19, Vite 8, TypeScript 5.9; 13 migrazioni DB; servizio email dev |
| 2026-04-02 | Onboarding in-page Split Veloce: registrazione inline non iscritti (POST /auth/register-for-team), addTeamMember bypass inviti per express, indicatore Stripe pendente |

---

*Documento redatto per sviluppatori. Aggiornare all'evolvere del progetto.*
