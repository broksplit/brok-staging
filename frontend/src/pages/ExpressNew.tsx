import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Zap,
  Trash2,
  ArrowRight,
  ArrowLeft,
  Copy,
  Check,
  Users,
  Search as SearchIcon,
  UserPlus,
  Eye,
  EyeOff,
  AlertTriangle,
  X,
  Loader2,
} from 'lucide-react';
import {
  getMe,
  createProject,
  addTeamMember,
  createPaymentLink,
  searchProfessionalsForTeam,
  registerForTeam,
} from '../services/api';
import { calcBrokFee } from '../lib/brokFee';
import { isValidOptionalEmail, EMAIL_HINT } from '../utils/validation';
import type { User, UserSearchProfessionalItem } from '../types';

interface Participant {
  key: string;
  name: string;
  email: string;
  userId?: string;
  percentage: number;
  isLead: boolean;
  stripeStatus?: string;
}

function fmtEuro(n: number): string {
  return n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

let keyCounter = 0;
function nextKey(): string {
  return `p-${++keyCounter}`;
}

export default function ExpressNew() {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [me, setMe] = useState<User | null>(null);

  const [amount, setAmount] = useState('');
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserSearchProfessionalItem[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const searchRef = useRef<HTMLDivElement>(null);

  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regShowPassword, setRegShowPassword] = useState(false);
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regError, setRegError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);
  const [createdProjectId, setCreatedProjectId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getMe().then((u) => {
      setMe(u);
      setParticipants([
        {
          key: nextKey(),
          name: u.full_name,
          email: u.email,
          userId: u.id,
          percentage: 100,
          isLead: true,
        },
      ]);
    });
  }, []);

  const totalAmount = parseFloat(amount) || 0;
  const usedPct = participants.reduce((s, p) => s + p.percentage, 0);
  const remainingPct = Math.max(0, 100 - usedPct);

  const handleSearch = useCallback(
    (q: string) => {
      setSearchQuery(q);
      clearTimeout(searchTimeout.current);
      if (q.trim().length < 2) {
        setSearchResults([]);
        setSearchOpen(false);
        return;
      }
      searchTimeout.current = setTimeout(async () => {
        try {
          const results = await searchProfessionalsForTeam(q);
          const existingIds = new Set(participants.map((p) => p.userId).filter(Boolean));
          setSearchResults(results.filter((r) => !existingIds.has(r.user_id)));
          setSearchOpen(true);
        } catch {
          setSearchResults([]);
        }
      }, 300);
    },
    [participants],
  );

  const addParticipantFromSearch = (item: UserSearchProfessionalItem) => {
    const defaultPct = Math.min(remainingPct, 50);
    setParticipants((prev) => {
      const lead = prev.find((p) => p.isLead);
      const newPct = Math.min(defaultPct, lead ? lead.percentage : remainingPct);
      const updated = prev.map((p) =>
        p.isLead ? { ...p, percentage: p.percentage - newPct } : p,
      );
      return [
        ...updated,
        {
          key: nextKey(),
          name: item.full_name,
          email: '',
          userId: item.user_id,
          percentage: newPct,
          isLead: false,
        },
      ];
    });
    setSearchQuery('');
    setSearchResults([]);
    setSearchOpen(false);
  };

  const openRegisterForm = () => {
    setRegName('');
    setRegEmail('');
    setRegPassword('');
    setRegError('');
    setRegShowPassword(false);
    setShowRegisterForm(true);
  };

  const handleRegisterAndAdd = async () => {
    if (!regName.trim() || !regEmail.trim() || regPassword.length < 6) {
      setRegError('Compila tutti i campi (password min. 6 caratteri)');
      return;
    }
    setRegSubmitting(true);
    setRegError('');
    try {
      const newUser = await registerForTeam({
        full_name: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
      });
      const defaultPct = Math.min(remainingPct, 50);
      setParticipants((prev) => {
        const lead = prev.find((p) => p.isLead);
        const newPct = Math.min(defaultPct, lead ? lead.percentage : remainingPct);
        const updated = prev.map((p) =>
          p.isLead ? { ...p, percentage: p.percentage - newPct } : p,
        );
        return [
          ...updated,
          {
            key: nextKey(),
            name: newUser.full_name,
            email: newUser.email,
            userId: newUser.id,
            percentage: newPct,
            isLead: false,
            stripeStatus: newUser.stripe_account_status,
          },
        ];
      });
      setShowRegisterForm(false);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Errore nella registrazione');
    } finally {
      setRegSubmitting(false);
    }
  };

  const removeParticipant = (key: string) => {
    setParticipants((prev) => {
      const removed = prev.find((p) => p.key === key);
      if (!removed) return prev;
      return prev
        .filter((p) => p.key !== key)
        .map((p) =>
          p.isLead ? { ...p, percentage: p.percentage + removed.percentage } : p,
        );
    });
  };

  const updateParticipantPct = (key: string, newPct: number) => {
    setParticipants((prev) => {
      const target = prev.find((p) => p.key === key);
      if (!target) return prev;
      const diff = newPct - target.percentage;
      const lead = prev.find((p) => p.isLead);
      if (lead && lead.percentage - diff < 0) return prev;
      return prev.map((p) => {
        if (p.key === key) return { ...p, percentage: newPct };
        if (p.isLead) return { ...p, percentage: p.percentage - diff };
        return p;
      });
    });
  };

  const canProceed =
    totalAmount > 0 &&
    participants.length >= 2 &&
    Math.abs(usedPct - 100) < 0.01 &&
    participants.every((p) => p.userId);

  const brokFee = calcBrokFee(totalAmount);
  const stripeFee = totalAmount * 0.012;

  const handleGenerate = async () => {
    if (!isValidOptionalEmail(clientEmail)) {
      setError('Email cliente: inserisci un indirizzo valido o lascia vuoto.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const project = await createProject({
        title: `Split ${fmtEuro(totalAmount)} €`,
        total_amount: totalAmount,
        client_name: clientName.trim() || undefined,
        client_email: clientEmail.trim() || undefined,
        is_express: true,
      });

      const leadParticipant = participants.find((p) => p.isLead);
      if (leadParticipant && me) {
        await addTeamMember(project.id, {
          user_id: me.id,
          percentage: leadParticipant.percentage,
          role: 'Capofila',
        });
      }

      for (const p of participants.filter((x) => !x.isLead)) {
        await addTeamMember(project.id, {
          user_id: p.userId,
          percentage: p.percentage,
          role: p.name || undefined,
        });
      }

      const { payment_link } = await createPaymentLink(project.id);
      setGeneratedLink(payment_link);
      setCreatedProjectId(project.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore nella creazione');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async () => {
    if (!generatedLink) return;
    await navigator.clipboard.writeText(generatedLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (generatedLink) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-8">
        <div className="glass-card p-8 max-w-md w-full text-center space-y-6">
          <div className="w-16 h-16 mx-auto rounded-full bg-brok/20 flex items-center justify-center">
            <Check className="w-8 h-8 text-brok-mid" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-brok-inverse mb-2">Link pronto!</h2>
            <p className="text-sm text-brok-muted">
              Invia questo link al cliente per ricevere il pagamento di{' '}
              <strong className="text-brok-inverse">€{fmtEuro(totalAmount)}</strong>
            </p>
          </div>
          <div className="glass-card p-3 flex items-center gap-2">
            <input
              readOnly
              value={generatedLink}
              className="flex-1 bg-transparent text-sm text-brok-inverse truncate outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="shrink-0 glass-btn-primary px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copiato' : 'Copia'}
            </button>
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => navigate(`/express/${createdProjectId}`)}
              className="glass-btn px-4 py-2.5 rounded-xl text-sm font-medium"
            >
              Vedi dettaglio split
            </button>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="text-sm text-brok-muted hover:text-brok-inverse transition"
            >
              Torna alla dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="max-w-lg mx-auto px-4 py-6 lg:py-10 space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brok/20 flex items-center justify-center">
            <Zap className="w-5 h-5 text-brok-mid" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-brok-inverse">Split Veloce</h1>
            <p className="text-xs text-brok-muted">Dividi un pagamento in pochi secondi</p>
          </div>
        </div>

        {/* Step indicators */}
        <div className="flex items-center gap-2">
          <div
            className={`h-1 flex-1 rounded-full transition-colors ${
              step >= 1 ? 'bg-brok-mid' : 'bg-white/10'
            }`}
          />
          <div
            className={`h-1 flex-1 rounded-full transition-colors ${
              step >= 2 ? 'bg-brok-mid' : 'bg-white/10'
            }`}
          />
        </div>

        {step === 1 && (
          <div className="space-y-5 animate-in fade-in">
            {/* Amount */}
            <div className="glass-card p-5 space-y-3">
              <label className="text-sm font-semibold text-brok-inverse">
                Importo totale
              </label>
              <div className="flex items-center gap-2">
                <span className="text-2xl font-bold text-brok-muted">€</span>
                <input
                  type="number"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0,00"
                  className="flex-1 bg-transparent text-3xl font-bold text-brok-inverse outline-none placeholder-white/20"
                  autoFocus
                />
              </div>
            </div>

            {/* Participants */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-brok-inverse flex items-center gap-2">
                  <Users className="w-4 h-4 text-brok-mid" />
                  Partecipanti
                </h3>
                <span className="text-xs text-brok-muted">{usedPct.toFixed(0)}% assegnato</span>
              </div>

              <div className="space-y-2">
                {participants.map((p) => (
                  <div
                    key={p.key}
                    className="glass-card p-3.5 flex items-center gap-3"
                  >
                    <div className="w-8 h-8 rounded-full glass-avatar-placeholder flex items-center justify-center text-xs font-semibold text-brok-mid shrink-0">
                      {(p.name || p.email || '?').charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      {p.isLead ? (
                        <p className="text-sm font-medium text-brok-inverse truncate">
                          {p.name} <span className="text-brok-muted text-xs">(Tu)</span>
                        </p>
                      ) : (
                        <div>
                          <p className="text-sm font-medium text-brok-inverse truncate">
                            {p.name || p.email || 'Partecipante'}
                          </p>
                          {p.email && (
                            <p className="text-xs text-brok-muted truncate">{p.email}</p>
                          )}
                        </div>
                      )}
                      {!p.isLead && p.stripeStatus && p.stripeStatus !== 'active' && (
                        <div className="flex items-center gap-1 mt-0.5">
                          <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
                          <span className="text-[11px] text-amber-400">
                            Stripe da collegare
                          </span>
                        </div>
                      )}
                      {totalAmount > 0 && (
                        <p className="text-xs text-brok-muted mt-0.5">
                          €{fmtEuro(totalAmount * (p.percentage / 100))}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={100}
                        value={p.percentage}
                        onChange={(e) =>
                          updateParticipantPct(p.key, Math.max(0, Math.min(100, Number(e.target.value))))
                        }
                        className="w-14 text-center bg-white/5 border border-white/10 rounded-lg py-1.5 text-sm font-semibold text-brok-inverse outline-none focus:border-brok/50"
                      />
                      <span className="text-xs text-brok-muted">%</span>
                      {!p.isLead && (
                        <button
                          type="button"
                          onClick={() => removeParticipant(p.key)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg text-brok-muted hover:text-red-400 hover:bg-red-500/10 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Search to add */}
              <div ref={searchRef} className="relative">
                <div className="glass-card flex items-center gap-2 px-3 py-2.5">
                  <SearchIcon className="w-4 h-4 text-brok-muted shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => handleSearch(e.target.value)}
                    placeholder="Cerca professionista per nome..."
                    className="flex-1 bg-transparent text-sm text-brok-inverse outline-none placeholder-white/20"
                  />
                </div>
                {searchOpen && searchResults.length > 0 && (
                  <div className="absolute z-20 top-full left-0 right-0 mt-1 glass-card max-h-48 overflow-y-auto">
                    {searchResults.map((r) => (
                      <button
                        key={r.user_id}
                        type="button"
                        onClick={() => addParticipantFromSearch(r)}
                        className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-white/5 transition text-left"
                      >
                        <div className="w-7 h-7 rounded-full glass-avatar-placeholder flex items-center justify-center text-xs font-semibold text-brok-mid shrink-0">
                          {r.full_name.charAt(0)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-brok-inverse truncate">
                            {r.full_name}
                          </p>
                          {r.city && (
                            <p className="text-xs text-brok-muted truncate">{r.city}</p>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {!showRegisterForm ? (
                <button
                  type="button"
                  onClick={openRegisterForm}
                  className="w-full glass-card glass-card-interactive flex items-center justify-center gap-2 p-3 text-sm font-medium text-brok-muted hover:text-brok-mid transition"
                >
                  <UserPlus className="w-4 h-4" />
                  Registra e aggiungi partecipante
                </button>
              ) : (
                <div className="glass-card p-4 space-y-3 border border-brok/30">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-brok-inverse flex items-center gap-2">
                      <UserPlus className="w-4 h-4 text-brok-mid" />
                      Nuovo partecipante
                    </h4>
                    <button
                      type="button"
                      onClick={() => setShowRegisterForm(false)}
                      className="w-6 h-6 flex items-center justify-center rounded text-brok-muted hover:text-brok-inverse transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-brok-muted">
                    Crea un account brøk per il partecipante. Potrà accedere con queste credenziali e collegare Stripe.
                  </p>
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Nome completo"
                      className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-brok-inverse outline-none focus:border-brok/50 placeholder-white/20"
                      autoFocus
                    />
                    <input
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="Email"
                      className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-brok-inverse outline-none focus:border-brok/50 placeholder-white/20"
                    />
                    <div className="relative">
                      <input
                        type={regShowPassword ? 'text' : 'password'}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Password (min. 6 caratteri)"
                        className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 pr-10 text-sm text-brok-inverse outline-none focus:border-brok/50 placeholder-white/20"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleRegisterAndAdd();
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setRegShowPassword(!regShowPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-brok-muted hover:text-brok-inverse transition"
                        tabIndex={-1}
                      >
                        {regShowPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  {regError && (
                    <p className="text-xs text-red-400">{regError}</p>
                  )}
                  <button
                    type="button"
                    onClick={handleRegisterAndAdd}
                    disabled={regSubmitting}
                    className="w-full glass-btn-primary px-4 py-2.5 rounded-lg text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {regSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                    {regSubmitting ? 'Registrazione...' : 'Registra e aggiungi'}
                  </button>
                </div>
              )}
            </div>

            {/* Progress bar */}
            {totalAmount > 0 && (
              <div className="space-y-1.5">
                <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-brok-mid/70 transition-all duration-300"
                    style={{ width: `${Math.min(usedPct, 100)}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-brok-muted">
                  <span>{usedPct.toFixed(0)}% assegnato</span>
                  <span>{remainingPct.toFixed(0)}% rimanente</span>
                </div>
              </div>
            )}

            {/* Next button */}
            <button
              type="button"
              onClick={() => setStep(2)}
              disabled={!canProceed}
              className="w-full glass-btn-primary px-5 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Riepilogo
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5 animate-in fade-in">
            {/* Summary card */}
            <div className="glass-card p-5 space-y-4">
              <h3 className="text-sm font-semibold text-brok-inverse">Riepilogo split</h3>
              <div className="flex justify-between items-baseline">
                <span className="text-brok-muted text-sm">Totale</span>
                <span className="text-2xl font-bold text-brok-inverse">
                  €{fmtEuro(totalAmount)}
                </span>
              </div>
              <div className="border-t border-white/[0.06] pt-3 space-y-2.5">
                {participants.map((p) => (
                  <div key={p.key} className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-6 h-6 rounded-full glass-avatar-placeholder flex items-center justify-center text-[10px] font-semibold text-brok-mid shrink-0">
                        {(p.name || '?').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <span className="text-sm text-brok-inverse truncate block">
                          {p.name || p.email || 'Partecipante'}
                          {p.isLead && (
                            <span className="text-brok-muted text-xs ml-1">(Tu)</span>
                          )}
                        </span>
                        {!p.isLead && p.stripeStatus && p.stripeStatus !== 'active' && (
                          <span className="text-[10px] text-amber-400 flex items-center gap-0.5">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            Stripe pendente
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0 ml-3">
                      <p className="text-sm font-semibold text-brok-inverse">
                        €{fmtEuro(totalAmount * (p.percentage / 100))}
                      </p>
                      <p className="text-[11px] text-brok-muted">{p.percentage}%</p>
                    </div>
                  </div>
                ))}
              </div>
              {participants.some((p) => !p.isLead && p.stripeStatus && p.stripeStatus !== 'active') && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-300/90">
                    Alcuni partecipanti non hanno ancora collegato Stripe.
                    Riceveranno il pagamento quando completeranno la configurazione del loro account.
                  </p>
                </div>
              )}
              <div className="border-t border-white/[0.06] pt-3 space-y-1.5 text-xs text-brok-muted">
                <div className="flex justify-between">
                  <span>Fee brøk</span>
                  <span>€{fmtEuro(brokFee)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Fee Stripe (stima)</span>
                  <span>€{fmtEuro(stripeFee)}</span>
                </div>
              </div>
            </div>

            {/* Client info (optional) */}
            <div className="glass-card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-brok-inverse">
                Dati cliente <span className="text-brok-muted font-normal">(opzionale)</span>
              </h3>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Nome del cliente"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-brok-inverse outline-none focus:border-brok/50 placeholder-white/20"
              />
              <input
                type="email"
                value={clientEmail}
                onChange={(e) => {
                  setClientEmail(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Email del cliente"
                className={`w-full bg-white/5 border rounded-lg px-3 py-2 text-sm text-brok-inverse outline-none focus:border-brok/50 placeholder-white/20 ${
                  clientEmail.trim() && !isValidOptionalEmail(clientEmail)
                    ? 'border-amber-500/50'
                    : 'border-white/10'
                }`}
              />
              {clientEmail.trim() && !isValidOptionalEmail(clientEmail) && (
                <p className="text-xs text-amber-400">{EMAIL_HINT}</p>
              )}
            </div>

            {error && (
              <div className="glass-card p-3 text-sm text-red-400 border-red-500/30 bg-red-500/10">
                {error}
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="glass-btn px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Indietro
              </button>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={submitting}
                className="flex-1 glass-btn-primary px-5 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting ? (
                  <span className="animate-pulse">Creazione in corso...</span>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    Genera link di pagamento
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
