# brøk — Catalogo Funzionalità e Logiche

> Documento operativo che descrive ogni funzionalità implementata, la sua logica, dove vive nel codice e come interagisce con il resto del sistema.

**Ultimo aggiornamento:** 2026-04-02  
**Manutenzione:** Aggiornare ad ogni nuova funzionalità o modifica significativa delle logiche esistenti.

---

## Indice

1. [Autenticazione e gestione utente](#1-autenticazione-e-gestione-utente)
2. [Profilo professionale](#2-profilo-professionale)
3. [Progetti — Flusso completo](#3-progetti--flusso-completo)
4. [Split Veloce (Express Mode)](#4-split-veloce-express-mode)
5. [Sistema inviti e negoziazione](#5-sistema-inviti-e-negoziazione)
6. [Posizioni aperte (Position Slots)](#6-posizioni-aperte-position-slots)
7. [Split payment e Stripe](#7-split-payment-e-stripe)
8. [Documenti progetto](#8-documenti-progetto)
9. [Timeline e milestone](#9-timeline-e-milestone)
10. [Ricerca professionisti](#10-ricerca-professionisti)
11. [Notifiche in-app](#11-notifiche-in-app)
12. [Email](#12-email)
13. [Chat / Messaggistica](#13-chat--messaggistica)
14. [Dashboard](#14-dashboard)
15. [Onboarding](#15-onboarding)

---

## 1. Autenticazione e gestione utente

### Funzionalità
- Registrazione con email, password, nome, professione, skill, città
- Login con email e password
- Token JWT (access 30min + refresh 7 giorni)
- Refresh automatico su scadenza access token
- Modifica nome utente

### Logica
- **Registrazione**: hash bcrypt della password, creazione User, generazione coppia JWT
- **Login**: verifica bcrypt, generazione coppia JWT
- **Refresh**: decodifica refresh token, verifica tipo `refresh`, genera nuova coppia
- **Protezione route**: middleware `get_current_user` decodifica JWT, carica User, verifica `type == "access"`
- **Frontend**: token salvati in `localStorage`, header `Authorization: Bearer` su ogni richiesta, retry automatico su 401 con refresh

### File
- Backend: `routers/auth.py`, `utils/auth.py`, `routers/dependencies.py`
- Frontend: `services/api.ts` (login, register, getMe, tryRefreshAccessToken), `App.tsx` (ProtectedRoute)

---

## 2. Profilo professionale

### Funzionalità
- Profilo pubblico con bio, tariffa oraria, città, coordinate GPS, raggio ricerca
- Slug URL-friendly per condivisione (`/profile/:slug`)
- Avatar caricabile (upload immagine)
- Link portfolio e LinkedIn
- Competenze a 3 livelli (category → subcategory → skill) con rating 1–5
- Flag disponibilità e nota disponibilità
- Dati fiscali: regime, codice ATECO, P.IVA

### Logica
- Il profilo è creato/aggiornato via `PUT /profile/me`
- Le skill sono gestite separatamente via `PUT /profile/me/skills`: sostituzione completa skill di una categoria
- L'avatar è uploadato via `POST /profile/me/avatar` (multipart), salvato in `uploads/avatars/`, servito come static file
- Il profilo pubblico è accessibile senza auth via slug

### File
- Backend: `routers/profile.py`, `models/professional_profile.py`, `models/professional_skill.py`
- Frontend: `pages/Profile.tsx`, `pages/PublicProfile.tsx`, `components/ProfileSkillEditor.tsx`, `components/GeoProfileEditor.tsx`

---

## 3. Progetti — Flusso completo

### Funzionalità
- Creazione progetto: titolo, descrizione, importo totale, dati cliente
- Stati: draft → active → paid (o cancelled/failed)
- Team: composizione con posizioni, inviti, percentuali
- Modifica: in draft tutto; in active solo titolo, descrizione, cliente
- Eliminazione: solo draft o cancelled
- Annullamento: solo active → cancelled (notifica collaboratori)
- Duplicazione: crea copia come draft con stessi membri
- Fee breakdown: calcolo fee brøk + Stripe per ogni membro

### Logica stati
| Da | A | Condizione |
|----|---|------------|
| draft | active | Generazione link pagamento (somma % = 100%) |
| active | paid | Webhook Stripe checkout.session.completed |
| active | cancelled | Capofila annulla |
| active | failed | Pagamento fallito |
| draft | (eliminato) | DELETE |
| cancelled | (eliminato) | DELETE |

### Logica modifica
- In `draft`: tutto modificabile (titolo, descrizione, importo, cliente, team)
- In `active`: solo titolo, descrizione, dati cliente (importo e team bloccati)
- In `paid`/`cancelled`/`failed`: nessuna modifica

### Logica duplicazione
- Crea nuovo progetto in `draft` con titolo "(copia)"
- Copia tutti i team members con stesse percentuali
- Non copia: payment data, inviti, documenti, timeline

### File
- Backend: `routers/projects.py`, `models/project.py`, `models/team_member.py`, `schemas/project.py`
- Frontend: `pages/NewProject.tsx`, `pages/EditProject.tsx`, `pages/ProjectDetail.tsx`, `components/ProjectSplitCard.tsx`, `components/ProjectActionsMenu.tsx`

---

## 4. Split Veloce (Express Mode)

### Funzionalità
- Creazione rapida split in 2 step senza passare dal flusso completo (posizioni, inviti, documenti)
- Step 1: importo totale + partecipanti (cerca professionisti registrati o inserisci manualmente)
- Step 2: riepilogo split con fee + dati cliente opzionali → genera link
- Risultato: link pagamento Stripe copiabile
- Dettaglio express: stato, partecipanti, azioni
- Promozione: convertire un express in progetto completo

### Logica
- Il progetto è creato con `is_express = true`
- Creazione: `createProject({is_express: true})` → `addTeamMember` per ogni partecipante → `createPaymentLink`
- Il capofila (lead) è aggiunto come primo membro con la sua percentuale
- Partecipanti possono essere: utenti registrati (via ricerca) o manuali (nome + email)
- Le percentuali devono sommare a 100% prima della generazione
- Il titolo auto-generato: "Split {importo} €"
- **Promozione**: `POST /projects/{id}/promote` → `is_express = false`, emette evento timeline
- Express routes nel frontend: skip dell'onboarding gate (skill non necessarie)

### Differenze rispetto al progetto completo
| Aspetto | Express | Completo |
|---------|---------|----------|
| Posizioni | No | Sì (macro + specifico) |
| Inviti/negoziazione | No (aggiunta diretta) | Sì (accept/decline/counter) |
| Documenti | No (ma accessibili dopo promote) | Sì |
| Timeline | Solo eventi base | Completa con milestone |
| Onboarding richiesto | No | Sì |

### File
- Backend: `routers/projects.py` (create con is_express, promote), `models/project.py` (campo is_express)
- Frontend: `pages/ExpressNew.tsx`, `pages/ExpressDetail.tsx`
- Migrazione: `013_project_is_express.py`

---

## 5. Sistema inviti e negoziazione

### Funzionalità
- Il capofila invia un invito a un professionista per un progetto
- L'invito specifica: percentuale o importo lordo, ruolo, messaggio, durata validità
- L'invitato può: accettare, rifiutare, controproporre una percentuale diversa
- Il capofila può: accettare la controproposta, revocare l'invito
- Gli inviti scadono automaticamente dopo la data di scadenza
- Pagina dedicata `/invitations` per gli inviti ricevuti

### Stati invito
| Stato | Descrizione |
|-------|-------------|
| pending | Inviato, in attesa di risposta |
| accepted | Accettato → membro creato |
| declined | Rifiutato (dall'invitato, dal sistema, o revocato dal capofila) |
| countered | L'invitato ha fatto controproposta, in attesa del capofila |
| expired | Scaduto senza risposta |

### Logica creazione invito
1. Verifica: progetto in draft, capofila proprietario, utente non già nel team
2. Se legato a posizione: verifica slot aperto e percentuale compatibile
3. Se senza posizione: verifica che la somma (team + inviti pending + posizioni) non superi 100%
4. Supporta: `proposed_percentage` (%) OPPURE `proposed_gross_amount` (€ lordi, convertiti in %)
5. Validità configurabile: 1–90 giorni (default 7)
6. Emette: notifica in-app + email all'invitato + evento timeline

### Logica accettazione
1. Verifica: invito pending, non scaduto, utente corretto
2. Crea `TeamMember` con percentuale e ruolo
3. Se legato a posizione: `fill_position_slot` → slot = filled
4. Declina automaticamente gli altri inviti sulla stessa posizione (gara al primo)
5. Notifica: capofila riceve notifica + email
6. Evento timeline: "X ha accettato l'invito (Y%)"

### Logica controproposta
1. L'invitato propone una nuova percentuale (`counter_percentage`)
2. La quota del capofila viene aggiornata (delta tra vecchia e nuova %)
3. Se legato a posizione: percentuale della posizione aggiornata; inviti fratelli declinati
4. Stato invito → `countered`
5. Il capofila può poi accettare (`accept-counter`) o lasciare scadere

### Logica scadenza
- `expire_stale_invitations()` chiamato all'inizio di ogni endpoint inviti
- Inviti pending con `expires_at < now` → `expired`
- Quota restituita al capofila
- Notifica inviata al capofila

### Logica revoca
- Il capofila può revocare un invito pending/countered
- Quota restituita al capofila
- Link di pagamento invalidato se già generato

### File
- Backend: `routers/team_invitations.py`, `routers/projects.py` (create invitation, position-slots), `models/team_invitation.py`, `services/invitation_service.py`, `schemas/invitation.py`
- Frontend: `pages/Invitations.tsx`, `services/api.ts` (accept, decline, counter, acceptCounter, listReceived)

---

## 6. Posizioni aperte (Position Slots)

### Funzionalità
- Il capofila definisce posizioni aperte nel progetto (es. "Sviluppo / Tech — Frontend Developer")
- Ogni posizione ha: macro-categoria, ruolo specifico, percentuale riservata
- La percentuale viene sottratta dalla quota del capofila
- Più inviti possono competere per la stessa posizione (gara al primo)
- Il primo invitato che accetta "copre" la posizione

### Macro-categorie disponibili
- Sviluppo / Tech
- Design & UX
- Marketing & growth
- Project management
- Contenuti & copy
- Legale & amministrazione
- Altro

### Logica
- **Creazione slot**: `POST /projects/{id}/position-slots` — scala la quota capofila
- **Eliminazione slot**: `DELETE /projects/{id}/position-slots/{slot_id}` — restituisce quota, declina inviti pendenti, invalida link pagamento
- **Fill**: quando un invito legato allo slot viene accettato, lo slot passa a `filled`
- **Gara**: quando lo slot è filled, tutti gli altri inviti pendenti per lo stesso slot vengono automaticamente declinati con notifica

### File
- Backend: `models/project_position_slot.py`, `routers/projects.py` (create/delete position-slots)
- Frontend: `constants/positionMacros.ts`, `components/TeamBuilder/`
- Migrazione: `012_project_position_slots.py`

---

## 7. Split payment e Stripe

### Funzionalità
- Onboarding Stripe Connect (Express) per ogni professionista
- Generazione link Checkout Session per il cliente
- Split automatico: al pagamento, transfer verso ogni account Connect del team
- Fee calcolate: brøk (tiered) + Stripe (1.2% stimato)

### Logica fee brøk (tiered)
| Importo progetto | Fee % |
|-----------------|-------|
| < 5.000€ | 1,5% |
| 5.000€ – 50.000€ | 1,2% |
| > 50.000€ | 1,0% |

### Logica Checkout Session
1. Verifica somma percentuali = 100%
2. Crea `stripe.checkout.Session`:
   - `line_items`: importo totale
   - `payment_intent_data.application_fee_amount`: fee brøk in centesimi
   - `payment_intent_data.transfer_group`: `project_{id}`
3. Salva `payment_link` e `stripe_checkout_session_id` sul progetto

### Logica Webhook (checkout.session.completed)
1. Carica progetto + team members con utenti
2. Per ogni membro con `stripe_account_id` e membership active:
   - Calcola netto (lordo - fee brøk proporzionale - fee Stripe proporzionale)
   - `stripe.Transfer.create` verso `stripe_account_id`
   - Salva `stripe_transfer_id` e `amount`
3. `project.status = "paid"`, crea record `Payment`
4. Notifica tutti i membri

### Logica Sync Account
- `POST /stripe/sync-account`: verifica `charges_enabled` e `payouts_enabled`
- Se entrambi true → `stripe_account_status = "active"`

### File
- Backend: `routers/stripe_router.py`, `routers/stripe_webhooks.py`, `routers/payments.py`, `services/stripe_service.py`, `services/payment_service.py`
- Frontend: `pages/StripeCallback.tsx`, `pages/StripeRefresh.tsx`, `pages/PaymentSuccess.tsx`, `lib/brokFee.ts`

---

## 8. Documenti progetto

### Funzionalità
- Upload file allegati al progetto (max 50MB)
- Categorie: contratto, brief, consegna, fattura, immagine, cad, altro
- Visibilità: `team` (tutti i membri) o `chief_only` (solo capofila)
- Download autenticato
- Preview in-app per formati supportati
- Modifica metadati (nome, descrizione, categoria, visibilità)
- Eliminazione (chi ha caricato + capofila)

### Formati supportati
| Tipo | MIME | Preview |
|------|------|---------|
| PDF | application/pdf | Sì (react-pdf) |
| Immagini | image/jpeg, png, gif, webp, svg+xml | Sì (inline) |
| Word | application/vnd.openxmlformats-officedocument.wordprocessingml.document | Sì (mammoth → HTML) |
| Excel | application/vnd.openxmlformats-officedocument.spreadsheetml.sheet | Sì (xlsx → tabella) |
| Testo | text/plain, text/csv, text/markdown | Sì (rendering testo/markdown) |
| DXF (CAD) | application/dxf, image/vnd.dxf | Sì (dxf-parser → canvas 2D) |
| DWG | image/vnd.dwg | No (solo download) |
| ZIP | application/zip | No (solo download) |
| Word legacy | application/msword | No (solo download) |
| Excel legacy | application/vnd.ms-excel | No (solo download) |

### Logica upload
1. Lettura file a chunk (1MB per volta) con limite 50MB
2. MIME sniffing via `filetype` (magic bytes) → fallback su struttura ZIP (docx/xlsx) → fallback su estensione
3. Validazione: MIME deve essere in `ALLOWED_MIME_TYPES`
4. Storage: `uploads/documents/{project_id}/{uuid}.{ext}`
5. Record `ProjectDocument` con metadati
6. Evento timeline: "X ha caricato «filename»"

### Logica preview
- PDF/immagini/testo: serviti come `FileResponse` con `content_disposition_type="inline"`
- DXF: letto come testo e restituito come JSON `{format: "dxf", text: ...}`
- Frontend: `DocumentPreviewModal` sceglie il viewer appropriato in base al MIME

### Logica permessi
| Azione | Chi può |
|--------|---------|
| Upload | Qualsiasi membro team (capofila o membro) |
| Lista | Membri team (filtrata per visibilità) |
| Download/Preview | Membri team (solo chief per `chief_only`) |
| Patch metadati | Chi ha caricato + capofila |
| Delete | Chi ha caricato + capofila |

### File
- Backend: `routers/documents.py`, `models/project_document.py`, `services/document_service.py`, `schemas/document.py`
- Frontend: `components/documents/ProjectDocumentsTab.tsx`, `DocumentCard.tsx`, `DocumentUploadModal.tsx`, `DocumentPreviewModal.tsx`, `DxfViewer.tsx`
- Migrazione: `009_project_documents.py`

---

## 9. Timeline e milestone

### Funzionalità
- Cronologia unificata di eventi automatici e milestone manuali
- Eventi automatici: registrati ad ogni azione significativa sul progetto
- Milestone manuali: creabili dal capofila, completabili/riapribili
- Filtri: tutti, solo eventi, solo milestone
- Ordinamento cronologico

### Tipi di evento automatico
| event_type | Trigger |
|------------|---------|
| `project_created` | Creazione progetto |
| `project_updated` | Modifica progetto, promozione express→completo, duplicazione |
| `project_cancelled` | Annullamento progetto |
| `member_invited` | Invito inviato o revocato |
| `member_accepted` | Invito accettato (diretto o controproposta) |
| `member_declined` | Invito rifiutato |
| `member_countered` | Controproposta inviata |
| `member_removed` | Membro rimosso dal team |
| `position_slot_created` | Posizione aperta |
| `position_slot_removed` | Posizione rimossa |
| `document_uploaded` | Documento caricato |
| `document_deleted` | Documento eliminato |
| `milestone_added` | Milestone creata |
| `milestone_edited` | Milestone modificata o riaperta |
| `milestone_completed` | Milestone completata |

Ogni evento porta: `actor_id` (chi ha fatto l'azione), `event_metadata` (JSONB con dettagli strutturati come ID invito, percentuale, nome file, ecc.).

### Logica milestone
- **Creazione**: solo capofila → `POST /projects/{id}/milestones`
- **Modifica**: capofila o autore → `PATCH /projects/{id}/milestones/{id}`
- **Completamento**: `POST .../milestones/{id}/complete` → `is_completed = true`, `completed_at`, `completed_by`
- **Riapertura**: `POST .../milestones/{id}/reopen` → reset completamento
- **Eliminazione**: `DELETE` (capofila o autore)

### Logica timeline unificata
- `GET /projects/{id}/timeline?filter=all|events|milestones`
- Unisce `ProjectTimelineEvent` e `ProjectMilestone`
- Ordinamento cronologico (`created_at` per eventi, `due_date` o `created_at` per milestone)
- Ogni voce ha `entry_type: "event" | "milestone"` come discriminatore per il frontend
- Limite: 400 eventi (configurabile)

### File
- Backend: `routers/timeline.py`, `models/project_timeline_event.py`, `models/project_milestone.py`, `services/timeline_service.py`, `schemas/timeline.py`
- Frontend: `components/timeline/ProjectTimeline.tsx`, `ProjectAudit.tsx`, `AddMilestoneModal.tsx`, `TimelineEventEntry.tsx`, `TimelineMilestoneEntry.tsx`, `TimelineDateSeparator.tsx`, `eventColors.ts`
- Migrazioni: `010_project_timeline_events.py`, `011_timeline_schema_and_milestones.py`

---

## 10. Ricerca professionisti

### Funzionalità
- Ricerca geografica su mappa (Leaflet) con filtri per skill, distanza, rating, disponibilità
- Ricerca per nome
- Autocomplete città con geocoding
- Risultati ordinati per distanza + numero skill corrispondenti
- Paginazione

### Logica
1. Frontend invia coordinate (lat/lon) + filtri a `POST /search/professionals`
2. Query SQL:
   - Calcolo distanza Haversine tra coordinate ricerca e `ProfessionalProfile`
   - Filtro: `haversine <= min(search_radius_km, max_distance_km)`
   - Join `ProfessionalSkill` per match su skill/category/subcategory
   - Filtro `self_rating >= min_rating`, `is_available`, nome (ILIKE)
3. Ordinamento per distanza e `skills_match_count`
4. Paginazione: `page` + `page_size`

### Ricerca rapida (Team Builder)
- `GET /users/search?q=...` — ricerca per nome, max 10 risultati
- Restituisce: user_id, nome, slug, avatar, città, top_skills, tariffa, disponibilità
- Usata nel Team Builder e in Express Mode per aggiungere partecipanti

### Catalogo skill
- Struttura a 3 livelli: category → subcategory → skill
- Definito in `backend/app/constants/skills.py`
- `GET /search/filters` → catalogo completo per UI
- `GET /search/suggestions?q=...` → autocomplete skill
- `skill_type`: software, specializzazione, competenza_tecnica

### File
- Backend: `routers/search.py`, `routers/users.py`, `models/professional_profile.py`, `models/professional_skill.py`, `constants/skills.py`
- Frontend: `pages/SearchProfessionals.tsx`, `components/ProfessionalCard.tsx`, `components/SkillFilterPanel.tsx`, `components/GeoFilter.tsx`

---

## 11. Notifiche in-app

### Funzionalità
- Campanella in header con contatore non letti
- Dropdown lista notifiche con link
- Marca singola come letta / marca tutte come lette
- Notifiche generate automaticamente da azioni sul sistema

### Tipi di notifica
| Tipo | Trigger | Destinatario |
|------|---------|--------------|
| `project_paid` | Webhook checkout completed | Tutti i membri team |
| `project_cancelled` | Annullamento progetto | Collaboratori (escluso capofila) |
| `added_to_team` | Aggiunta membro al team | L'utente aggiunto |
| `payment_link_ready` | Generazione link pagamento | Collaboratori (escluso capofila) |
| `invitation_received` | Creazione invito | L'invitato |
| `invitation_accepted` | Accettazione invito | Il capofila |
| `invitation_declined` | Rifiuto invito | Il capofila |
| `invitation_countered` | Controproposta | Il capofila |
| `invitation_expired` | Scadenza automatica | Il capofila |
| `invitation_superseded` | Posizione coperta da altro | Invitati declinati |
| `counter_accepted` | Capofila accetta controproposta | L'invitato |

### Logica
- `notify_user()` crea record `Notification` nel DB
- Il campo `data` (opzionale) contiene metadati extra (es. invitation_id, project_id)
- Frontend: `NotificationBell` polling `getUnreadCount()`, dropdown con `listNotifications()`

### File
- Backend: `routers/notifications.py`, `models/notification.py`, `services/notification_service.py`
- Frontend: `components/NotificationBell.tsx`

---

## 12. Email

### Funzionalità
- Template email per invito ricevuto (dettagli quota, ruolo, scadenza, link)
- Notifica semplice per: accettazione, rifiuto, controproposta
- In dev: log su console (nessun invio reale)
- In prod: integrabile con SMTP / Resend / SendGrid

### Logica
- `send_email()`: controlla flag `debug_email`; se true logga; se false dovrebbe inviare via SMTP (non ancora configurato)
- `invitation_received_email()`: template completo con campi dinamici
- `simple_notify_email()`: subject + body generico
- Invio in background via FastAPI `BackgroundTasks`

### File
- Backend: `services/email_service.py`

---

## 13. Chat / Messaggistica

### Funzionalità
- Chat 1:1 tra utenti
- Lista conversazioni con ultimo messaggio e contatore non letti
- Messaggi con timestamp e stato lettura
- Associazione opzionale a progetto

### Logica
- `GET /chat/conversations` → lista conversazioni raggruppate per altro utente
- `GET /chat/messages?other_user_id=...` → messaggi con un utente specifico
- `POST /chat/messages` → invio messaggio (recipient_id, content, project_id opzionale)
- `read_at` impostato quando il destinatario visualizza i messaggi

### File
- Backend: `routers/chat.py`, `models/message.py`, `schemas/chat.py`
- Frontend: `pages/Chat.tsx`

---

## 14. Dashboard

### Funzionalità
- Hero KPI: totale incassato, progetti attivi, split completati
- Due card modalità: "Split Veloce" e "Nuovo Progetto"
- Azioni rapide (ricerca, chat, profilo)
- Sezione inviti pendenti con azioni rapide (accept/decline)
- Feed attività recente (notifiche)
- Lista progetti ordinata per stato (active → draft → paid → failed → cancelled)
- Preview chat non lette
- Layout responsive: lista compatta mobile, griglia desktop

### Logica caricamento
- All data caricato in parallelo: `getMe`, `listProjects`, `listReceivedInvitations`, `listNotifications`, `listChatConversations`
- Ordinamento progetti: per stato (priority map) poi per data creazione decrescente
- Flash messages per feedback azioni (duplica, elimina, ecc.)

### File
- Frontend: `pages/Dashboard.tsx`, `components/dashboard/DashboardHeroKPI.tsx`, `QuickActionsRow.tsx`, `RecentActivityFeed.tsx`, `UnreadChatsPreview.tsx`, `PendingInvitesSection.tsx`

---

## 15. Onboarding

### Funzionalità
- Wizard iniziale obbligatorio per completare il profilo
- Richiede: bio, competenze, configurazione Stripe
- Gate: se il profilo non è completo, redirect automatico a `/onboarding`
- Bypass per: Express routes, dettaglio progetto, se `onboarding_completed` in localStorage

### Logica
- `OnboardingGate` in `App.tsx` verifica se il profilo esiste e ha almeno 1 skill
- Se no: redirect a `/onboarding`
- Al completamento: `localStorage.setItem('onboarding_completed', 'true')`

### File
- Frontend: `pages/Onboarding.tsx`, `App.tsx` (OnboardingGate)

---

## Appendice: Mappa endpoint API completa

### Auth
| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| POST | `/auth/register` | Registrazione |
| POST | `/auth/login` | Login |
| POST | `/auth/refresh` | Refresh token |
| GET | `/auth/me` | Utente corrente |
| PATCH | `/auth/me` | Aggiorna nome |

### Profilo
| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| GET | `/profile/me` | Il mio profilo |
| PUT | `/profile/me` | Aggiorna profilo |
| PUT | `/profile/me/skills` | Aggiorna skill |
| POST | `/profile/me/avatar` | Upload avatar |
| GET | `/profile/:slug` | Profilo pubblico |

### Progetti
| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| GET | `/projects` | Lista progetti |
| POST | `/projects` | Crea progetto |
| GET | `/projects/:id` | Dettaglio progetto |
| PUT | `/projects/:id` | Aggiorna progetto |
| DELETE | `/projects/:id` | Elimina progetto |
| POST | `/projects/:id/cancel` | Annulla progetto |
| POST | `/projects/:id/duplicate` | Duplica progetto |
| POST | `/projects/:id/promote` | Promuovi express → completo |
| GET | `/projects/:id/fee-breakdown` | Breakdown fee |
| POST | `/projects/:id/payment-link` | Genera link pagamento |

### Team
| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| POST | `/projects/:id/members` | Aggiungi membro |
| PUT | `/projects/:id/members/:mid` | Aggiorna membro |
| DELETE | `/projects/:id/members/:mid` | Rimuovi membro |

### Posizioni
| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| POST | `/projects/:id/position-slots` | Crea posizione |
| DELETE | `/projects/:id/position-slots/:sid` | Rimuovi posizione |

### Inviti (da progetto, capofila)
| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| GET | `/projects/:id/invitations` | Lista inviti progetto |
| POST | `/projects/:id/invitations` | Crea invito |
| DELETE | `/projects/:id/invitations/:iid` | Revoca invito |

### Inviti (invitato)
| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| GET | `/invitations/received` | I miei inviti ricevuti |
| GET | `/invitations/pending-count` | Contatore pending |
| POST | `/invitations/:id/accept` | Accetta invito |
| POST | `/invitations/:id/decline` | Rifiuta invito |
| POST | `/invitations/:id/counter` | Controproposta |
| POST | `/invitations/:id/accept-counter` | Accetta controproposta (capofila) |

### Documenti
| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| GET | `/projects/:id/documents` | Lista documenti |
| POST | `/projects/:id/documents` | Upload documento |
| GET | `/projects/:id/documents/:did/download` | Download |
| GET | `/projects/:id/documents/:did/preview` | Preview |
| PATCH | `/projects/:id/documents/:did` | Modifica metadati |
| DELETE | `/projects/:id/documents/:did` | Elimina documento |

### Timeline e Milestone
| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| GET | `/projects/:id/timeline` | Timeline unificata |
| POST | `/projects/:id/milestones` | Crea milestone |
| PATCH | `/projects/:id/milestones/:mid` | Modifica milestone |
| POST | `/projects/:id/milestones/:mid/complete` | Completa milestone |
| POST | `/projects/:id/milestones/:mid/reopen` | Riapri milestone |
| DELETE | `/projects/:id/milestones/:mid` | Elimina milestone |

### Ricerca
| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| POST | `/search/professionals` | Ricerca geo + skill |
| GET | `/search/filters` | Catalogo skill |
| GET | `/search/suggestions?q=` | Autocomplete skill |
| GET | `/users/search?q=` | Ricerca rapida per team |

### Geo
| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| GET | `/geo/autocomplete?q=` | Autocomplete città |
| GET | `/geo/reverse?lat=&lon=` | Reverse geocoding |

### Chat
| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| GET | `/chat/conversations` | Lista conversazioni |
| GET | `/chat/messages?other_user_id=` | Messaggi con utente |
| POST | `/chat/messages` | Invia messaggio |

### Notifiche
| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| GET | `/notifications` | Lista notifiche |
| GET | `/notifications/unread-count` | Contatore non letti |
| PATCH | `/notifications/:id/read` | Marca come letta |
| PATCH | `/notifications/read-all` | Marca tutte come lette |

### Stripe
| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| GET | `/stripe/onboarding-link` | Link onboarding |
| POST | `/stripe/sync-account` | Sync stato account |
| POST | `/webhooks/stripe` | Webhook Stripe |

---

*Documento redatto per sviluppatori. Aggiornare all'evolvere del progetto.*
