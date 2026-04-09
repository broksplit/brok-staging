const API_BASE = import.meta.env.VITE_API_URL || (typeof window !== 'undefined' ? '/api' : 'http://localhost:8000');

/** URL assoluta per asset (es. avatar). Usa API_BASE per path relativi. */
export function getAssetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  return `${API_BASE}${path.startsWith('/') ? path : '/' + path}`;
}

function getToken(): string | null {
  return localStorage.getItem('access_token');
}

function getHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

/** Solo Bearer, senza Content-Type (GET binari / preview / download). */
function getAuthHeadersOnly(): Record<string, string> {
  const token = getToken();
  const h: Record<string, string> = {};
  if (token) h['Authorization'] = `Bearer ${token}`;
  return h;
}

async function apiFetch(url: string, init?: RequestInit, didRefreshOnce = false) {
  try {
    const res = await fetch(`${API_BASE}${url}`, init);
    if (res.status === 401 && !didRefreshOnce) {
      const refreshed = await tryRefreshAccessToken();
      if (refreshed?.access_token) {
        // Aggiorna header Authorization sulla request corrente e ritenta una sola volta.
        const token = refreshed.access_token;
        if (init?.headers) {
          if (init.headers instanceof Headers) {
            init.headers.set('Authorization', `Bearer ${token}`);
          } else if (typeof init.headers === 'object') {
            (init.headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
          }
        }
        return apiFetch(url, init, true);
      }
      // Se refresh fallisce, ripulisci token: ProtectedRoute li rimuove e rimanda al login.
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
    }
    return res;
  } catch (err) {
    if (err instanceof TypeError && err.message === 'Failed to fetch') {
      throw new Error('Impossibile raggiungere il server. Verifica che il backend sia avviato (porta 8000).');
    }
    throw err;
  }
}

async function tryRefreshAccessToken(): Promise<{ access_token: string; refresh_token: string } | null> {
  const refresh_token = localStorage.getItem('refresh_token');
  if (!refresh_token) return null;

  const res = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token }),
  });

  if (!res.ok) return null;
  const data = (await res.json()) as { access_token: string; refresh_token: string };
  localStorage.setItem('access_token', data.access_token);
  localStorage.setItem('refresh_token', data.refresh_token);
  return { access_token: data.access_token, refresh_token: data.refresh_token };
}

export async function login(email: string, password: string) {
  const res = await apiFetch('/auth/login', {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Login fallito');
  }
  const responseData = await res.json();
  localStorage.setItem('access_token', responseData.access_token);
  localStorage.setItem('refresh_token', responseData.refresh_token);
  return responseData;
}

export async function register(data: {
  email: string;
  password: string;
  full_name: string;
  profession_type: string;
  skills: string[];
  location_city: string;
  location_region?: string;
  location_country?: string;
}) {
  const res = await apiFetch('/auth/register', {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Registrazione fallita');
  }
  const authData = await res.json();
  localStorage.setItem('access_token', authData.access_token);
  localStorage.setItem('refresh_token', authData.refresh_token);
  return authData;
}

export async function registerForTeam(data: {
  email: string;
  password: string;
  full_name: string;
}): Promise<{ id: string; email: string; full_name: string; stripe_account_status: string }> {
  const res = await apiFetch('/auth/register-for-team', {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Registrazione fallita');
  }
  return res.json();
}

export async function getMe(): Promise<import('../types').User> {
  const res = await apiFetch('/auth/me', { headers: getHeaders() });
  if (!res.ok) throw new Error('Non autenticato');
  return res.json();
}

export async function updateMe(data: { full_name?: string }): Promise<import('../types').User> {
  const res = await apiFetch('/auth/me', {
    method: 'PATCH',
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore aggiornamento');
  }
  return res.json();
}

export async function uploadAvatar(file: File): Promise<{ avatar_url: string }> {
  const formData = new FormData();
  formData.append('file', file);
  const token = getToken();
  const res = await fetch(`${API_BASE}/profile/me/avatar`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(typeof err.detail === 'string' ? err.detail : 'Errore caricamento avatar');
  }
  const data = await res.json();
  return { avatar_url: data.avatar_url };
}

export async function getStripeConnectLink(): Promise<{ url: string }> {
  const res = await apiFetch('/users/stripe-connect-link', { headers: getHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(typeof err.detail === 'string' ? err.detail : 'Stripe non disponibile');
  }
  return res.json();
}

export async function syncStripeAccount(): Promise<{ status: string }> {
  const res = await apiFetch('/stripe/sync-account', {
    method: 'POST',
    headers: getHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(typeof err.detail === 'string' ? err.detail : 'Errore sincronizzazione Stripe');
  }
  return res.json();
}

export async function getStripeOnboardingLink(): Promise<{ url: string }> {
  const res = await apiFetch('/stripe/onboarding-link', { headers: getHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(typeof err.detail === 'string' ? err.detail : 'Stripe non disponibile');
  }
  return res.json();
}

export async function getMyProfileOrNull(): Promise<import('../types').ProfessionalProfileMeWithSkills | null> {
  const res = await apiFetch('/profile/me', { headers: getHeaders() });
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error('Errore nel caricamento del profilo');
  }
  return res.json();
}

export async function listProjects(): Promise<import('../types').Project[]> {
  const res = await apiFetch('/projects', { headers: getHeaders() });
  if (!res.ok) throw new Error('Errore nel caricamento progetti');
  const data = await res.json();
  return data.map((p: any) => ({ ...p, total_amount: Number(p.total_amount) }));
}

export async function getProject(id: string): Promise<import('../types').Project> {
  const res = await apiFetch(`/projects/${id}`, { headers: getHeaders() });
  if (!res.ok) throw new Error('Progetto non trovato');
  const data = await res.json();
  return { ...data, total_amount: Number(data.total_amount) };
}

export async function createProject(data: {
  title: string;
  description?: string;
  total_amount: number;
  client_name?: string;
  client_email?: string;
  is_express?: boolean;
}) {
  const res = await apiFetch('/projects', {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err));
  }
  return res.json();
}

/** Estrae messaggi utili da risposte FastAPI/Pydantic (422, 400, ecc.). */
export function formatApiError(err: { detail?: unknown }): string {
  const d = err.detail;
  if (typeof d === 'string') return d;

  if (Array.isArray(d) && d.length > 0) {
    const parts: string[] = [];
    for (const item of d) {
      if (item === null || item === undefined) continue;
      if (typeof item === 'string') {
        parts.push(item);
        continue;
      }
      if (typeof item === 'object') {
        const o = item as Record<string, unknown>;
        const msg = o.msg ?? o.message;
        if (typeof msg === 'string') {
          parts.push(msg);
        }
      }
    }
    if (parts.length > 0) {
      const joined = parts.join(' · ');
      if (/email|Email/i.test(joined)) return 'Inserisci un indirizzo email valido';
      return joined;
    }
  }

  if (d && typeof d === 'object' && !Array.isArray(d)) {
    const o = d as Record<string, unknown>;
    if (typeof o.message === 'string') return o.message;
  }

  return 'Dati non validi';
}

export async function updateProject(
  id: string,
  data: Partial<{
    title: string;
    description: string;
    total_amount: number;
    client_name: string;
    client_email: string;
  }>
) {
  const res = await apiFetch(`/projects/${id}`, {
    method: 'PUT',
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore nell\'aggiornamento');
  }
  return res.json();
}

export async function deleteProject(id: string) {
  const res = await apiFetch(`/projects/${id}`, {
    method: 'DELETE',
    headers: getHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore nell\'eliminazione');
  }
}

export async function cancelProject(id: string) {
  const res = await apiFetch(`/projects/${id}/cancel`, {
    method: 'POST',
    headers: getHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore nell\'annullamento');
  }
}

export async function duplicateProject(id: string): Promise<import('../types').Project> {
  const res = await apiFetch(`/projects/${id}/duplicate`, {
    method: 'POST',
    headers: getHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore nella duplicazione');
  }
  return res.json();
}

export async function promoteProject(id: string): Promise<import('../types').Project> {
  const res = await apiFetch(`/projects/${id}/promote`, {
    method: 'POST',
    headers: getHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore nella promozione');
  }
  return res.json();
}

export async function addTeamMember(
  projectId: string,
  data: { user_id?: string; email?: string; percentage: number; role?: string }
) {
  const res = await apiFetch(`/projects/${projectId}/members`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore nell\'aggiunta membro');
  }
  return res.json();
}

export async function createPositionSlot(
  projectId: string,
  data: {
    macro_category: string;
    specific_role?: string;
    percentage: number;
    sort_order?: number;
  }
) {
  const res = await apiFetch(`/projects/${projectId}/position-slots`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({
      macro_category: data.macro_category,
      specific_role: data.specific_role,
      percentage: data.percentage,
      sort_order: data.sort_order ?? 0,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore creazione posizione');
  }
  return res.json() as Promise<{
    id: string;
    macro_category: string;
    specific_role: string | null;
    percentage: number;
    status: string;
    sort_order: number;
  }>;
}

export async function createProjectInvitation(
  projectId: string,
  data: {
    invited_user_id: string;
    /** Esclusivo rispetto a proposed_gross_amount. */
    proposed_percentage?: number;
    proposed_gross_amount?: number;
    role?: string;
    message?: string;
    /** Giorni entro cui l'invito resta valido (backend: 1–90, default 7). */
    offer_valid_days?: number;
    position_slot_id?: string;
  }
) {
  const body: Record<string, unknown> = {
    invited_user_id: data.invited_user_id,
    role: data.role,
    message: data.message,
    ...(data.offer_valid_days != null ? { offer_valid_days: data.offer_valid_days } : {}),
    ...(data.position_slot_id ? { position_slot_id: data.position_slot_id } : {}),
  };
  if (data.proposed_gross_amount != null && data.proposed_gross_amount > 0) {
    body.proposed_gross_amount = data.proposed_gross_amount;
  } else if (data.proposed_percentage != null) {
    body.proposed_percentage = data.proposed_percentage;
  }
  const res = await apiFetch(`/projects/${projectId}/invitations`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore invito');
  }
  return res.json();
}

export async function revokeProjectInvitation(projectId: string, invitationId: string) {
  const res = await apiFetch(`/projects/${projectId}/invitations/${invitationId}`, {
    method: 'DELETE',
    headers: getHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore revoca invito');
  }
  return res.json();
}

export async function listReceivedInvitations(): Promise<import('../types').ReceivedInvitationItem[]> {
  const res = await apiFetch('/invitations/received', { headers: getHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const msg = formatApiError(err);
    if (res.status === 404) {
      throw new Error(
        msg ||
          'Endpoint inviti non trovato (404). Ricostruisci il backend: dalla cartella del progetto esegui `docker compose build backend` e `docker compose up -d backend`, oppure riavvia uvicorn se usi il backend locale.',
      );
    }
    throw new Error(msg || `Errore caricamento inviti (${res.status})`);
  }
  return res.json();
}

export async function getPendingInvitationsCount(): Promise<number> {
  const res = await apiFetch('/invitations/pending-count', { headers: getHeaders() });
  if (!res.ok) return 0;
  const d = (await res.json()) as { count: number };
  return d.count ?? 0;
}

export async function acceptInvitation(invitationId: string) {
  const res = await apiFetch(`/invitations/${invitationId}/accept`, {
    method: 'POST',
    headers: getHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore');
  }
  return res.json();
}

export async function declineInvitation(invitationId: string, message?: string) {
  const res = await apiFetch(`/invitations/${invitationId}/decline`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(message ? { message } : {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore');
  }
  return res.json();
}

export async function counterInvitation(
  invitationId: string,
  data: { counter_percentage: number; response_message?: string }
) {
  const res = await apiFetch(`/invitations/${invitationId}/counter`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore');
  }
  return res.json();
}

export async function acceptCounterInvitation(invitationId: string) {
  const res = await apiFetch(`/invitations/${invitationId}/accept-counter`, {
    method: 'POST',
    headers: getHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore');
  }
  return res.json();
}

/** Ricerca rapida professionisti per Team Builder (nome, skill, città). Max 10 risultati. */
export async function searchProfessionalsForTeam(
  q: string
): Promise<import('../types').UserSearchProfessionalItem[]> {
  const query = encodeURIComponent((q || '').trim());
  if (!query) return [];
  const res = await apiFetch(`/users/search?q=${query}`, { headers: getHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore nella ricerca');
  }
  return res.json();
}

/** @deprecated Usa searchProfessionalsForTeam. Mantenuto per SplitCalculator (da rimuovere). */
export async function searchUsers(params: {
  q?: string;
}): Promise<import('../types').UserSearchResult[]> {
  const items = await searchProfessionalsForTeam(params.q || '');
  return items.map((u) => ({
    id: u.user_id,
    full_name: u.full_name,
    email: '', // nuovo endpoint non espone email
    profession_type: u.profession,
    skills: u.top_skills,
    location_city: u.city,
    location_region: null,
  }));
}

export async function updateTeamMember(
  projectId: string,
  memberId: string,
  data: { percentage: number; role?: string }
) {
  const res = await apiFetch(`/projects/${projectId}/members/${memberId}`, {
    method: 'PUT',
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore nell\'aggiornamento');
  }
  return res.json();
}

export async function removeTeamMember(projectId: string, memberId: string) {
  const res = await apiFetch(`/projects/${projectId}/members/${memberId}`, {
    method: 'DELETE',
    headers: getHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Errore nella rimozione');
  }
}

export async function getFeeBreakdown(
  projectId: string
): Promise<import('../types').FeeBreakdownResponse> {
  const res = await apiFetch(`/projects/${projectId}/fee-breakdown`, {
    headers: getHeaders(),
  });
  if (!res.ok) throw new Error('Errore nel calcolo fee');
  const data = await res.json();
  return {
    ...data,
    total_amount: Number(data.total_amount),
    total_brok_fee: Number(data.total_brok_fee),
    total_stripe_fee: Number(data.total_stripe_fee),
  };
}

export async function createPaymentLink(projectId: string): Promise<{ payment_link: string }> {
  const res = await apiFetch(`/projects/${projectId}/payment-link`, {
    method: 'POST',
    headers: getHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore nella generazione link');
  }
  const data = await res.json();
  return { payment_link: data.payment_link };
}

export function logout() {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
}

/** Notifiche */
export async function listNotifications(unreadOnly = false): Promise<import('../types').Notification[]> {
  const params = new URLSearchParams();
  if (unreadOnly) params.set('unread_only', 'true');
  const res = await apiFetch(`/notifications?${params}`, { headers: getHeaders() });
  if (!res.ok) throw new Error('Errore nel caricamento notifiche');
  return res.json();
}

export async function getUnreadCount(): Promise<{ count: number }> {
  const res = await apiFetch('/notifications/unread-count', { headers: getHeaders() });
  if (!res.ok) throw new Error('Errore');
  return res.json();
}

export async function markNotificationRead(id: string) {
  const res = await apiFetch(`/notifications/${id}/read`, {
    method: 'PATCH',
    headers: getHeaders(),
  });
  if (!res.ok) throw new Error('Errore');
}

export async function markAllNotificationsRead() {
  const res = await apiFetch('/notifications/read-all', {
    method: 'PATCH',
    headers: getHeaders(),
  });
  if (!res.ok) throw new Error('Errore');
}

/** Chat */
export interface ChatConversation {
  other_user_id: string;
  other_user_name: string;
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
}

export interface ChatMessage {
  id: string;
  sender_id: string;
  recipient_id: string;
  content: string;
  project_id: string | null;
  created_at: string;
  read_at: string | null;
}

export async function listChatConversations(): Promise<ChatConversation[]> {
  const res = await apiFetch('/chat/conversations', { headers: getHeaders() });
  if (!res.ok) throw new Error('Errore nel caricamento chat');
  return res.json();
}

export async function getChatMessages(otherUserId: string): Promise<ChatMessage[]> {
  const res = await apiFetch(`/chat/messages?other_user_id=${encodeURIComponent(otherUserId)}`, {
    headers: getHeaders(),
  });
  if (!res.ok) throw new Error('Errore nel caricamento messaggi');
  return res.json();
}

export async function sendChatMessage(data: {
  recipient_id: string;
  content: string;
  project_id?: string | null;
}): Promise<ChatMessage> {
  const res = await apiFetch('/chat/messages', {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore invio messaggio');
  }
  return res.json();
}

export async function geoAutocomplete(
  q: string,
  limit = 5
): Promise<{ display_name: string; full_label: string; lat: number; lon: number }[]> {
  const params = new URLSearchParams({ q: q.trim(), limit: String(limit) });
  const res = await apiFetch(`/geo/autocomplete?${params}`);
  if (!res.ok) return [];
  return res.json();
}

export async function geoReverse(
  lat: number,
  lon: number
): Promise<{ city: string; lat: number; lon: number }> {
  const params = new URLSearchParams({ lat: String(lat), lon: String(lon) });
  const res = await apiFetch(`/geo/reverse?${params}`);
  if (!res.ok) throw new Error('Reverse geocoding fallito');
  return res.json();
}

export async function updateMyProfile(data: {
  bio?: string | null;
  hourly_rate?: number | null;
  phone?: string | null;
  tax_regime?: string | null;
  ateco_code?: string | null;
  has_vat?: boolean | null;
  vat_number?: string | null;
  primary_category?: string | null;
  primary_profession?: string | null;
  city?: string | null;
  country?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  search_radius_km?: number | null;
  is_available?: boolean | null;
  availability_note?: string | null;
  avatar_url?: string | null;
  portfolio_url?: string | null;
  linkedin_url?: string | null;
}): Promise<void> {
  const res = await apiFetch('/profile/me', {
    method: 'PUT',
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore nell\'aggiornamento del profilo');
  }
}

export async function getMyProfile(): Promise<import('../types').ProfessionalProfileMeWithSkills> {
  const res = await apiFetch('/profile/me', { headers: getHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore nel caricamento del profilo');
  }
  return res.json();
}

export async function updateMyProfileSkills(
  payload: {
    category: string;
    profession: string;
    skills: { skill: string; skill_type: string; self_rating: number }[];
  },
): Promise<import('../types').ProfessionalSkillItem[]> {
  const res = await apiFetch('/profile/me/skills', {
    method: 'PUT',
    headers: getHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore nel salvataggio delle competenze');
  }
  return res.json();
}

export async function getSearchFilters(): Promise<import('../types').SkillsCatalog> {
  const res = await apiFetch('/search/filters', { headers: getHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore nel caricamento dei filtri');
  }
  return res.json();
}

export async function searchSuggestions(
  q: string
): Promise<import('../types').SkillSuggestionItem[]> {
  const query = encodeURIComponent(q.trim());
  const res = await apiFetch(`/search/suggestions?q=${query}`, { headers: getHeaders() });
  if (!res.ok) return [];
  return res.json();
}

export async function geocodeCity(city: string, country = 'IT'): Promise<{ latitude: number; longitude: number }> {
  const params = new URLSearchParams({ city: city.trim(), country: country.trim() });
  const res = await apiFetch(`/search/geocode?${params}`, { headers: getHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(typeof err.detail === 'string' ? err.detail : 'Città non trovata');
  }
  return res.json();
}

export async function getProfileBySlug(
  slug: string
): Promise<import('../types').ProfessionalProfilePublic> {
  const res = await apiFetch(`/profile/${encodeURIComponent(slug)}`);
  if (!res.ok) {
    if (res.status === 404) throw new Error('Profilo non trovato');
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore nel caricamento del profilo');
  }
  const data = await res.json();
  return {
    ...data,
    hourly_rate: data.hourly_rate != null ? Number(data.hourly_rate) : null,
  };
}

export async function searchProfessionals(params: {
  latitude: number;
  longitude: number;
  name?: string | null;
  skills?: string[];
  categories?: string[];
  subcategories?: string[];
  min_rating?: number;
  only_available?: boolean;
  max_distance_km?: number;
  page?: number;
  page_size?: number;
}): Promise<import('../types').ProfessionalSearchResponse> {
  const res = await apiFetch('/search/professionals', {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({
      latitude: params.latitude,
      longitude: params.longitude,
      name: params.name?.trim() || undefined,
      skills: params.skills ?? [],
      categories: params.categories ?? [],
      subcategories: params.subcategories ?? [],
      min_rating: params.min_rating ?? undefined,
      only_available: params.only_available ?? true,
      max_distance_km: params.max_distance_km ?? undefined,
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore nella ricerca');
  }
  return res.json();
}

// --- Documenti progetto ---

export async function listProjectDocuments(
  projectId: string
): Promise<import('../types').ProjectDocument[]> {
  const res = await apiFetch(`/projects/${projectId}/documents`, { headers: getHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore caricamento documenti');
  }
  return res.json();
}

export async function patchProjectDocument(
  projectId: string,
  docId: string,
  data: Partial<{
    display_name: string | null;
    description: string | null;
    file_category: import('../types').ProjectDocumentCategory;
    visible_to: 'team' | 'chief_only';
  }>
) {
  const res = await apiFetch(`/projects/${projectId}/documents/${docId}`, {
    method: 'PATCH',
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore aggiornamento documento');
  }
  return res.json() as Promise<import('../types').ProjectDocument>;
}

export async function deleteProjectDocument(projectId: string, docId: string) {
  const res = await apiFetch(`/projects/${projectId}/documents/${docId}`, {
    method: 'DELETE',
    headers: getHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore eliminazione documento');
  }
  return res.json();
}

export async function downloadProjectDocument(projectId: string, docId: string, filename: string) {
  const res = await apiFetch(`/projects/${projectId}/documents/${docId}/download`, {
    headers: getAuthHeadersOnly(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore download');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function uploadProjectDocumentWithProgress(
  projectId: string,
  file: File,
  fields: {
    display_name?: string;
    description?: string;
    file_category: import('../types').ProjectDocumentCategory;
    visible_to: 'team' | 'chief_only';
  },
  onProgress: (percent: number) => void
): Promise<import('../types').ProjectDocument> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const form = new FormData();
    form.append('file', file);
    if (fields.display_name?.trim()) form.append('display_name', fields.display_name.trim());
    if (fields.description?.trim()) form.append('description', fields.description.trim());
    form.append('file_category', fields.file_category);
    form.append('visible_to', fields.visible_to);

    xhr.open('POST', `${API_BASE}/projects/${projectId}/documents`);
    const token = getToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as import('../types').ProjectDocument);
        } catch {
          reject(new Error('Risposta non valida'));
        }
      } else {
        try {
          const err = JSON.parse(xhr.responseText) as { detail?: string };
          reject(new Error(typeof err.detail === 'string' ? err.detail : 'Upload fallito'));
        } catch {
          reject(new Error('Upload fallito'));
        }
      }
    };
    xhr.onerror = () => reject(new Error('Errore di rete'));
    xhr.send(form);
  });
}

/** GET preview: blob (PDF, immagini, office…) o JSON per DXF. */
export async function fetchDocumentPreview(
  projectId: string,
  docId: string
): Promise<
  | { kind: 'json'; data: { format: string; text: string } }
  | { kind: 'blob'; blob: Blob; mime: string }
> {
  const res = await apiFetch(`/projects/${projectId}/documents/${docId}/preview`, {
    headers: getAuthHeadersOnly(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore anteprima');
  }
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    const data = (await res.json()) as { format: string; text: string };
    return { kind: 'json', data };
  }
  const blob = await res.blob();
  return { kind: 'blob', blob, mime: ct.split(';')[0].trim() || 'application/octet-stream' };
}

// --- Timeline progetto (eventi + milestone) ---

export async function listProjectTimeline(
  projectId: string,
  filter?: 'events' | 'milestones' | 'all',
): Promise<import('../types').TimelineEntry[]> {
  const qs = filter && filter !== 'all' ? `?filter=${filter}` : '';
  const res = await apiFetch(`/projects/${projectId}/timeline${qs}`, { headers: getHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore caricamento timeline');
  }
  return res.json();
}

export async function createProjectMilestone(
  projectId: string,
  data: { title: string; description?: string; due_date?: string | null }
) {
  const res = await apiFetch(`/projects/${projectId}/milestones`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore creazione milestone');
  }
  return res.json();
}

export async function patchProjectMilestone(
  projectId: string,
  milestoneId: string,
  data: { title?: string; description?: string | null; due_date?: string | null }
) {
  const res = await apiFetch(`/projects/${projectId}/milestones/${milestoneId}`, {
    method: 'PATCH',
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore aggiornamento milestone');
  }
  return res.json();
}

export async function completeProjectMilestone(projectId: string, milestoneId: string) {
  const res = await apiFetch(`/projects/${projectId}/milestones/${milestoneId}/complete`, {
    method: 'POST',
    headers: getHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore');
  }
  return res.json();
}

export async function reopenProjectMilestone(projectId: string, milestoneId: string) {
  const res = await apiFetch(`/projects/${projectId}/milestones/${milestoneId}/reopen`, {
    method: 'POST',
    headers: getHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore');
  }
  return res.json();
}

export async function deleteProjectMilestone(projectId: string, milestoneId: string) {
  const res = await apiFetch(`/projects/${projectId}/milestones/${milestoneId}`, {
    method: 'DELETE',
    headers: getHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatApiError(err) || 'Errore eliminazione');
  }
  return res.json();
}
