# brøk – Punto della situazione

**Ultimo aggiornamento**: 19 marzo 2025

---

## Stato generale

brøk è un SaaS per freelance italiani che gestisce split di pagamento tramite Stripe Connect. L’app ha un tema **dark green**: sfondo scuro (#0a1a0f), testo chiaro, accenti verde brøk (#1B5E37).

---

## Completato

### 1. Stripe Connect
- Creazione account Express con `capabilities` (transfers + card_payments)
- Messaggio user-friendly se Connect non è abilitato (link al Dashboard)
- Messaggio errore inline nella pagina Profilo (no più `alert`)

### 2. Pagina Profilo
- Layout verticale con navigazione ad anchor (5 sezioni)
- Barra progresso completamento (nome, città, posizione, competenze, Stripe)
- **Dati Personali**: avatar upload, nome, email (readonly), telefono, bio (300 char), portfolio, LinkedIn
- **Dati Professionali**: regime fiscale, P.IVA, ATECO, categoria, professione, tariffa oraria
- **Posizione**: GeoProfileEditor con autocomplete città
- **Competenze**: ProfileSkillEditor (chip con contrasto)
- **Account Stripe**: stato + pulsante “COLLEGA IL TUO ACCOUNT STRIPE”

### 3. Pagina Cerca Professionisti
- Barra ricerca: SearchBar (skill) + GeoFilter (città con autocomplete) + pulsante Cerca
- **Ricerca per nome**: filtro “Nome” nel menu “+ Aggiungi filtro”
- **Autocomplete città**: GeoFilter con suggest da `geoAutocomplete` (debounce 400ms)
- Filtri attivi come chip removibili: skill, nome, solo disponibili, rating minimo
- Menu filtri: distanza max, rating minimo, solo disponibili, nome
- Griglia 2 colonne (1 su mobile)
- **ProfessionalCard**: badge km, professione (primary_profession), top skill con stelle, “+ Aggiungi al team”, avatar

### 4. Backend
- Migrazione 005: campi estesi profilo (`phone`, `tax_regime`, `ateco_code`, `has_vat`, `primary_category`, `primary_profession`)
- `PATCH /auth/me` per `full_name`
- `POST /profile/me/avatar` per upload avatar
- API ricerca: parametro `name` (ILIKE su full_name) + `primary_profession` nei risultati

---

## Da configurare manualmente

1. **Stripe Dashboard**
   - Connect attivo
   - Tipo Express
   - Redirect URIs corretti per onboarding

2. **Variabili ambiente**
   - `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `JWT_SECRET`, `FRONTEND_URL`

---

## Completato (ultimo aggiornamento)

- **Profilo pubblico** `/profile/:slug`: `primary_profession`, avatar con `getAssetUrl`, professione+città in header
- **profile_slug backfill**: generato automaticamente se mancante (GET /profile/me, PUT /profile/me)
- **Flusso pagamento**: il capofila viene aggiunto come membro team con la quota residua; totale sempre 100%

## Possibili evoluzioni

- Ricerca per nome integrata direttamente nella SearchBar (attualmente nel menu filtri)
- Autocomplete professioni dal catalogo
- Notifiche / email per inviti team
- Dashboard analytics per freelancer

---

## File principali

| Area | File |
|------|------|
| Backend Stripe | `backend/app/routers/stripe_router.py` |
| Backend profilo | `backend/app/routers/profile.py` |
| Backend ricerca | `backend/app/routers/search.py` |
| Frontend Profilo | `frontend/src/pages/Profile.tsx` |
| Frontend Ricerca | `frontend/src/pages/SearchProfessionals.tsx` |
| GeoFilter | `frontend/src/components/GeoFilter.tsx` |
| ProfessionalCard | `frontend/src/components/ProfessionalCard.tsx` |
| SearchBar | `frontend/src/components/SearchBar.tsx` |
