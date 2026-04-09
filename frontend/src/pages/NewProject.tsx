import { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Plus, Trash2, ChevronRight, ChevronLeft } from 'lucide-react';
import {
  createProject,
  addTeamMember,
  createProjectInvitation,
  createPositionSlot,
  getMe,
  getMyProfile,
} from '../services/api';
import InviteOfferDurationSelect, {
  DEFAULT_OFFER_VALID_DAYS,
} from '../components/InviteOfferDurationSelect';
import ProfessionalSearchPanel from '../components/TeamBuilder/ProfessionalSearchPanel';
import { POSITION_MACRO_CATEGORIES } from '../constants/positionMacros';
import type {
  ProjectPositionDraft,
  ProfessionalSearchResult,
  CandidateWithOffer,
  TeamBuilderMember,
  UserSearchProfessionalItem,
} from '../types';
import {
  EMAIL_HINT,
  isGrossOverPositionBudget,
  isValidOptionalEmail,
} from '../utils/validation';

function mapSearchResultToTeamItem(p: ProfessionalSearchResult): UserSearchProfessionalItem {
  return {
    user_id: p.user_id,
    full_name: p.full_name,
    profile_slug: p.profile_slug,
    avatar_url: p.avatar_url,
    city: p.city,
    top_skills: (p.skills ?? []).slice(0, 5).map((s) => s.skill),
    top_skill_ratings: [],
    hourly_rate: p.hourly_rate,
    is_available: p.is_available,
    profession: p.primary_profession,
  };
}

export default function NewProject() {
  const navigate = useNavigate();
  const location = useLocation();
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [amountTouched, setAmountTouched] = useState(false);
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientEmailError, setClientEmailError] = useState('');
  const [positions, setPositions] = useState<ProjectPositionDraft[]>([]);
  const [currentUser, setCurrentUser] = useState<{ id: string; full_name: string; avatar_url?: string | null } | null>(
    null
  );
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [inviteOfferDays, setInviteOfferDays] = useState(DEFAULT_OFFER_VALID_DAYS);

  const addProfessional = (location.state as { addProfessional?: ProfessionalSearchResult })?.addProfessional;
  const addedRef = useRef(false);

  useEffect(() => {
    if (!addProfessional || !currentUser || addedRef.current) return;
    addedRef.current = true;
    const mapped = mapSearchResultToTeamItem(addProfessional);
    setPositions((prev) => {
      let rows = prev;
      if (rows.length === 0) {
        rows = [
          {
            localKey: crypto.randomUUID(),
            macro_category: POSITION_MACRO_CATEGORIES[0],
            specific_role: '',
            percentage: 10,
            candidates: [],
          },
        ];
      }
      const next = [...rows];
      const i = 0;
      if (!next[i].candidates.some((c) => c.user.user_id === mapped.user_id)) {
        next[i] = {
          ...next[i],
          candidates: [...next[i].candidates, { user: mapped, grossEuro: '' }],
        };
      }
      return next;
    });
    setWizardStep(3);
    navigate('/projects/new', { replace: true, state: {} });
  }, [addProfessional, currentUser, navigate]);

  useEffect(() => {
    Promise.all([getMe(), getMyProfile().catch(() => null)])
      .then(([me, profile]) => {
        setCurrentUser({
          id: me.id,
          full_name: me.full_name,
          avatar_url: profile?.avatar_url ?? null,
        });
      })
      .catch(() => setCurrentUser(null));
  }, []);

  const parseAmount = (s: string) => parseFloat(String(s).replace(',', '.')) || 0;
  const amountNum = parseAmount(totalAmount);
  const amountInvalid = amountTouched && (totalAmount.trim() === '' || amountNum <= 0);

  const positionsPctSum = positions.reduce((a, p) => a + p.percentage, 0);
  const chiefRemainder = Math.max(0, 100 - positionsPctSum);
  const candidateGrossInvalid = positions.some((p) =>
    p.candidates.some((c) => isGrossOverPositionBudget(c.grossEuro, amountNum, p.percentage))
  );

  const addPositionRow = () => {
    setPositions((prev) => [
      ...prev,
      {
        localKey: crypto.randomUUID(),
        macro_category: POSITION_MACRO_CATEGORIES[0],
        specific_role: '',
        percentage: 10,
        candidates: [],
      },
    ]);
  };

  const removePosition = (localKey: string) => {
    setPositions((prev) => prev.filter((p) => p.localKey !== localKey));
  };

  const updatePosition = (localKey: string, patch: Partial<ProjectPositionDraft>) => {
    setPositions((prev) => prev.map((p) => (p.localKey === localKey ? { ...p, ...patch } : p)));
  };

  const validateStep1 = () => {
    setAmountTouched(true);
    const amount = parseAmount(totalAmount);
    if (amount <= 0) {
      setError('Importo non valido.');
      return false;
    }
    if (!title.trim()) {
      setError('Inserisci un titolo per il progetto');
      return false;
    }
    if (!isValidOptionalEmail(clientEmail)) {
      setClientEmailError(EMAIL_HINT);
      setError('Email cliente: formato non valido.');
      return false;
    }
    setClientEmailError('');
    setError('');
    return true;
  };

  const validateStep2 = () => {
    if (positions.length === 0) {
      setError('Aggiungi almeno una posizione da coprire.');
      return false;
    }
    if (positionsPctSum > 100) {
      setError('La somma delle percentuali delle posizioni non può superare il 100%.');
      return false;
    }
    for (const p of positions) {
      if (p.percentage <= 0 || p.percentage > 100) {
        setError('Ogni posizione deve avere una percentuale tra 1 e 100.');
        return false;
      }
    }
    setError('');
    return true;
  };

  const createProjectAndSlots = async () => {
    const amount = parseAmount(totalAmount);
    const project = await createProject({
      title: title.trim(),
      description: description?.trim() || undefined,
      total_amount: amount,
      client_name: clientName?.trim() || undefined,
      client_email: clientEmail?.trim() || undefined,
    });
    await addTeamMember(project.id, {
      user_id: currentUser!.id,
      percentage: 100,
      role: 'Capofila',
    });
    const slotIds: string[] = [];
    for (let i = 0; i < positions.length; i++) {
      const p = positions[i];
      const slot = await createPositionSlot(project.id, {
        macro_category: p.macro_category,
        specific_role: p.specific_role.trim() || undefined,
        percentage: p.percentage,
        sort_order: i,
      });
      slotIds.push(slot.id);
    }
    return { project, slotIds };
  };

  const handleSaveDraft = async () => {
    if (!validateStep1() || !validateStep2()) return;
    if (!currentUser) return;
    setLoading(true);
    setError('');
    try {
      const { project } = await createProjectAndSlots();
      navigate(`/projects/${project.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore nel salvataggio bozza');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!validateStep1() || !validateStep2()) return;
    if (!currentUser) return;

    setLoading(true);
    setError('');
    try {
      const { project, slotIds } = await createProjectAndSlots();

      for (let i = 0; i < positions.length; i++) {
        const p = positions[i];
        const slotId = slotIds[i];
        const roleLabel = (p.specific_role.trim() || p.macro_category).slice(0, 100);
        for (const cand of p.candidates) {
          const gross = parseFloat(String(cand.grossEuro).replace(',', '.')) || 0;
          const maxGross = (amountNum * p.percentage) / 100;
          if (gross > 0 && gross - maxGross > 0.01) {
            throw new Error(
              `Importo per ${cand.user.full_name} supera il budget della posizione (max €${maxGross.toFixed(2)})`
            );
          }
          await createProjectInvitation(project.id, {
            invited_user_id: cand.user.user_id,
            ...(gross > 0
              ? { proposed_gross_amount: gross }
              : { proposed_percentage: p.percentage }),
            role: roleLabel,
            position_slot_id: slotId,
            offer_valid_days: inviteOfferDays,
          });
        }
      }

      navigate(`/projects/${project.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore nella creazione');
    } finally {
      setLoading(false);
    }
  };

  const canProceed1 = !amountInvalid && title.trim().length > 0;
  const canProceed2 = positions.length > 0 && positionsPctSum <= 100 && positions.every((p) => p.percentage > 0);

  return (
    <div className="min-h-screen">
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="flex items-center gap-2 text-sm text-brok-muted mb-2">
          <span className={wizardStep === 1 ? 'text-brok font-medium' : ''}>1. Dati</span>
          <ChevronRight className="w-4 h-4" />
          <span className={wizardStep === 2 ? 'text-brok font-medium' : ''}>2. Figure</span>
          <ChevronRight className="w-4 h-4" />
          <span className={wizardStep === 3 ? 'text-brok font-medium' : ''}>3. Candidati</span>
        </div>
        <h1 className="text-2xl font-bold text-brok-inverse mb-6">Nuovo Progetto</h1>

        <div className="space-y-6">
          {wizardStep === 1 && (
            <div className="glass-card border-l-4 border-l-brok p-6 shadow-lg shadow-black/20">
              <h2 className="font-semibold text-brok-inverse mb-4">Dati progetto</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-brok-inverse mb-1">Titolo</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    className="glass-field w-full py-2"
                    placeholder="Es. Sito web aziendale"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-brok-inverse mb-1">
                    Descrizione (opzionale)
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={2}
                    className="glass-field w-full py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-brok-inverse mb-1">
                    Importo totale (€)
                  </label>
                  <input
                    type="text"
                    value={totalAmount}
                    onChange={(e) => {
                      setTotalAmount(e.target.value.replace(/[^0-9,.]/g, ''));
                      setError('');
                    }}
                    onBlur={() => setAmountTouched(true)}
                    className={`glass-field w-full py-2 ${
                      amountInvalid ? 'border-red-500/50' : 'border-white/10'
                    }`}
                    placeholder="5000"
                  />
                  {amountInvalid && (
                    <p className="mt-1 text-sm text-red-400">
                      Importo non valido. Inserisci un numero maggiore di zero.
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-brok-inverse mb-1">Nome cliente</label>
                    <input
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="glass-field w-full py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-brok-inverse mb-1">Email cliente</label>
                    <input
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      value={clientEmail}
                      onChange={(e) => {
                        setClientEmail(e.target.value);
                        if (clientEmailError) setClientEmailError('');
                        setError('');
                      }}
                      onBlur={() =>
                        setClientEmailError(
                          clientEmail.trim() && !isValidOptionalEmail(clientEmail) ? EMAIL_HINT : ''
                        )
                      }
                      aria-invalid={Boolean(clientEmailError)}
                      className={`glass-field w-full py-2 ${clientEmailError ? 'ring-2 ring-red-500/50' : ''}`}
                      placeholder="cliente@esempio.it"
                    />
                    {clientEmailError && (
                      <p className="mt-1 text-sm text-red-400" role="alert">
                        {clientEmailError}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {wizardStep === 2 && currentUser && (
            <div className="glass-card border-l-4 border-l-brok p-6 space-y-4">
              <div>
                <h2 className="font-semibold text-brok-inverse">Quali figure ti servono?</h2>
                <p className="text-sm text-brok-muted mt-1">
                  Prima scegli la macro-categoria, poi il ruolo specifico e la quota. La somma delle posizioni non
                  può superare il 100%: il resto resta al capofila. Puoi salvare in bozza senza candidati e inviare le
                  proposte in seguito, anche una alla volta, dalla scheda progetto.
                </p>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-brok-muted">
                  Totale posizioni: <strong className="text-brok-inverse">{positionsPctSum.toFixed(0)}%</strong>
                </span>
                <span className="text-brok-muted">
                  Tua quota residua: <strong className="text-brok">{chiefRemainder.toFixed(0)}%</strong>
                </span>
              </div>
              {positions.map((p) => (
                <div
                  key={p.localKey}
                  className="rounded-xl border border-white/10 bg-brok-surface/40 p-4 space-y-3"
                >
                  <div className="flex justify-between gap-2">
                    <span className="text-xs font-medium text-brok-muted uppercase tracking-wide">Posizione</span>
                    <button
                      type="button"
                      onClick={() => removePosition(p.localKey)}
                      className="text-brok-muted hover:text-red-400 p-1"
                      aria-label="Rimuovi posizione"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-brok-muted mb-1">Macro</label>
                      <select
                        value={p.macro_category}
                        onChange={(e) => updatePosition(p.localKey, { macro_category: e.target.value })}
                        className="glass-field w-full py-2 text-sm"
                      >
                        {POSITION_MACRO_CATEGORIES.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-brok-muted mb-1">Ruolo specifico</label>
                      <input
                        type="text"
                        value={p.specific_role}
                        onChange={(e) => updatePosition(p.localKey, { specific_role: e.target.value })}
                        placeholder="Es. Backend Python"
                        className="glass-field w-full py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-brok-muted mb-1">Quota %</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={p.percentage}
                        onChange={(e) =>
                          updatePosition(p.localKey, { percentage: Math.max(1, parseInt(e.target.value, 10) || 0) })
                        }
                        className="glass-field w-full py-2 text-sm"
                      />
                    </div>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={addPositionRow}
                className="inline-flex items-center gap-2 text-sm text-brok hover:underline"
              >
                <Plus className="w-4 h-4" />
                Aggiungi figura
              </button>
            </div>
          )}

          {wizardStep === 3 && currentUser && (
            <>
              <div className="glass-card border-l-4 border-l-brok p-6 shadow-lg shadow-black/20">
                <InviteOfferDurationSelect
                  id="new-project-offer-days"
                  value={inviteOfferDays}
                  onChange={setInviteOfferDays}
                />
              </div>
              <div className="space-y-8">
                <p className="text-sm text-brok-muted">
                  Per ogni candidato puoi indicare un <strong className="text-brok-inverse">importo lordo in €</strong>{' '}
                  (personalizzato); se lasci vuoto, si propone la quota % massima della posizione. Figure analoghe
                  possono ricevere importi diversi. Puoi inviare solo alcune proposte ora e le altre dal progetto in
                  bozza.{' '}
                  <strong className="text-brok-inverse">
                    Il primo che accetta (o la cui controproposta accetti) chiude la posizione
                  </strong>
                  ; gli altri ricevono un invito annullato.
                </p>
                {positions.map((p) => (
                  <PositionCandidateSection
                    key={p.localKey}
                    position={p}
                    projectTotalAmount={amountNum}
                    onChange={(candidates) => updatePosition(p.localKey, { candidates })}
                    excludeUserId={currentUser.id}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-red-500/20 text-red-400 text-sm border border-red-500/30">
            {error}
          </div>
        )}

        <div className="mt-8 flex flex-wrap gap-4">
          {wizardStep > 1 && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setWizardStep((s) => (s === 3 ? 2 : 1) as 1 | 2 | 3);
              }}
              className="inline-flex items-center gap-2 px-6 py-3 border border-white/20 text-brok-inverse rounded-lg hover:bg-white/10"
            >
              <ChevronLeft className="w-4 h-4" />
              Indietro
            </button>
          )}
          {wizardStep === 1 && (
            <button
              type="button"
              disabled={!canProceed1}
              onClick={() => {
                if (validateStep1()) setWizardStep(2);
              }}
              className="inline-flex items-center gap-2 px-6 py-3 bg-brok text-white font-medium rounded-lg hover:bg-brok-hover disabled:opacity-50"
            >
              Avanti
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
          {wizardStep === 2 && (
            <>
              <button
                type="button"
                disabled={loading || !canProceed2}
                onClick={() => {
                  if (validateStep2()) void handleSaveDraft();
                }}
                className="px-6 py-3 border border-white/25 text-brok-inverse rounded-lg hover:bg-white/10 disabled:opacity-50"
              >
                {loading ? 'Salvataggio...' : 'Salva bozza'}
              </button>
              <button
                type="button"
                disabled={!canProceed2}
                onClick={() => {
                  if (validateStep2()) setWizardStep(3);
                }}
                className="inline-flex items-center gap-2 px-6 py-3 bg-brok text-white font-medium rounded-lg hover:bg-brok-hover disabled:opacity-50"
              >
                Avanti: candidati
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
          {wizardStep === 3 && (
            <>
              <button
                type="button"
                disabled={loading || !canProceed2}
                onClick={() => {
                  if (validateStep2()) void handleSaveDraft();
                }}
                className="px-6 py-3 border border-white/25 text-brok-inverse rounded-lg hover:bg-white/10 disabled:opacity-50"
              >
                {loading ? 'Salvataggio...' : 'Salva bozza (nessun invito)'}
              </button>
              <button
                type="button"
                onClick={handleCreate}
                disabled={loading || !canProceed2 || candidateGrossInvalid}
                className="px-6 py-3 bg-brok text-white font-medium rounded-lg hover:bg-brok-hover disabled:opacity-50 disabled:cursor-not-allowed"
                title={
                  candidateGrossInvalid
                    ? 'Correggi gli importi che superano il budget delle posizioni'
                    : undefined
                }
              >
                {loading ? 'Creazione...' : 'Crea e invia proposte'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="px-6 py-3 border border-white/20 text-brok-inverse rounded-lg hover:bg-white/10"
          >
            Annulla
          </button>
        </div>
      </div>
    </div>
  );
}

function PositionCandidateSection({
  position,
  projectTotalAmount,
  onChange,
  excludeUserId,
}: {
  position: ProjectPositionDraft;
  projectTotalAmount: number;
  onChange: (candidates: CandidateWithOffer[]) => void;
  excludeUserId: string;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterChips, setFilterChips] = useState<string[]>([]);

  const maxBudgetEur =
    projectTotalAmount > 0 ? (projectTotalAmount * position.percentage) / 100 : 0;

  const teamAsMembers: TeamBuilderMember[] = position.candidates.map((c) => ({
    user_id: c.user.user_id,
    full_name: c.user.full_name,
    percentage: position.percentage,
    role: '',
    profile_slug: c.user.profile_slug,
    avatar_url: c.user.avatar_url,
    profession: c.user.profession,
    city: c.user.city ?? undefined,
  }));

  return (
    <div className="glass-card border border-white/10 p-4 space-y-3">
      <h3 className="font-semibold text-brok-inverse">
        {position.macro_category}
        {position.specific_role?.trim() ? ` — ${position.specific_role.trim()}` : ''}{' '}
        <span className="text-brok">({position.percentage}%)</span>
      </h3>
      <p className="text-xs text-brok-muted">
        Budget massimo posizione: ca. €{maxBudgetEur.toLocaleString('it-IT', { maximumFractionDigits: 0 })} lordo.
        Importo per candidato opzionale; vuoto = intera quota %.
      </p>
      <ProfessionalSearchPanel
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        filterChips={filterChips}
        onFilterChipsChange={setFilterChips}
        teamMembers={teamAsMembers}
        onAddToTeam={(prof) => {
          if (position.candidates.some((x) => x.user.user_id === prof.user_id)) return;
          onChange([...position.candidates, { user: prof, grossEuro: '' }]);
        }}
        excludeUserId={excludeUserId}
      />
      {position.candidates.length > 0 && (
        <ul className="space-y-2 pt-2 border-t border-white/10">
          {position.candidates.map((c) => {
            const grossOver = isGrossOverPositionBudget(
              c.grossEuro,
              projectTotalAmount,
              position.percentage
            );
            return (
              <li key={c.user.user_id} className="space-y-1 text-sm text-brok-inverse">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex-1 min-w-[120px] font-medium">{c.user.full_name}</span>
                  <label className="flex items-center gap-1 text-brok-muted">
                    <span className="text-xs whitespace-nowrap">€ lordo</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="auto"
                      value={c.grossEuro}
                      aria-invalid={grossOver}
                      onChange={(e) => {
                        const v = e.target.value.replace(/[^0-9,.]/g, '');
                        onChange(
                          position.candidates.map((x) =>
                            x.user.user_id === c.user.user_id ? { ...x, grossEuro: v } : x
                          )
                        );
                      }}
                      className={`glass-field w-24 py-1 px-2 text-sm ${
                        grossOver ? 'ring-2 ring-red-500/50' : ''
                      }`}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      onChange(position.candidates.filter((x) => x.user.user_id !== c.user.user_id))
                    }
                    className="text-xs text-red-400 hover:underline"
                  >
                    Rimuovi
                  </button>
                </div>
                {grossOver && (
                  <p className="text-xs text-red-400 pl-0 sm:pl-[calc(120px+0.5rem)]" role="alert">
                    Supera il massimale della posizione (max ca. €
                    {maxBudgetEur.toLocaleString('it-IT', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                    ).
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
