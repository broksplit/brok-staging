import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Zap,
  Copy,
  Check,
  ArrowUpRight,
  ArrowLeft,
  Trash2,
  XCircle,
  FolderOpen,
} from 'lucide-react';
import {
  getProject,
  getMe,
  deleteProject,
  cancelProject,
  createPaymentLink,
  promoteProject,
} from '../services/api';
import { calcBrokFee } from '../lib/brokFee';
import ConfirmModal from '../components/ConfirmModal';
import type { Project, User } from '../types';

function fmtEuro(n: number): string {
  return n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const statusLabels: Record<string, string> = {
  draft: 'Bozza',
  active: 'In attesa di pagamento',
  paid: 'Pagato',
  cancelled: 'Annullato',
  failed: 'Fallito',
};

const statusStyles: Record<string, string> = {
  draft: 'bg-white/10 text-brok-muted border border-white/10',
  active: 'bg-amber-500/20 text-amber-400 border border-amber-500/25',
  paid: 'bg-brok/30 text-brok-mid border border-brok/35',
  cancelled: 'bg-white/10 text-brok-muted border border-white/10',
  failed: 'bg-red-500/20 text-red-400 border border-red-500/25',
};

export default function ExpressDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [project, setProject] = useState<Project | null>(null);
  const [me, setMe] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [generatingLink, setGeneratingLink] = useState(false);

  useEffect(() => {
    if (!id) return;
    Promise.all([getProject(id), getMe().catch(() => null)])
      .then(([proj, user]) => {
        setProject(proj);
        setMe(user);
      })
      .catch(() => setError('Progetto non trovato'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleCopy = async () => {
    if (!project?.payment_link) return;
    await navigator.clipboard.writeText(project.payment_link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDelete = async () => {
    if (!id) return;
    setActionLoading(true);
    try {
      await deleteProject(id);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore');
    } finally {
      setActionLoading(false);
      setConfirmDelete(false);
    }
  };

  const handleCancel = async () => {
    if (!id) return;
    setActionLoading(true);
    try {
      await cancelProject(id);
      const updated = await getProject(id);
      setProject(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore');
    } finally {
      setActionLoading(false);
      setConfirmCancel(false);
    }
  };

  const handlePromote = async () => {
    if (!id) return;
    setPromoting(true);
    try {
      await promoteProject(id);
      navigate(`/projects/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore');
      setPromoting(false);
    }
  };

  const handleGenerateLink = async () => {
    if (!id) return;
    setGeneratingLink(true);
    setError('');
    try {
      const { payment_link } = await createPaymentLink(id);
      setProject((p) => (p ? { ...p, payment_link, status: 'active' } : null));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore');
    } finally {
      setGeneratingLink(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-brok-muted">Caricamento...</div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="glass-card p-8 text-center max-w-sm">
          <p className="text-brok-muted mb-4">{error || 'Progetto non trovato'}</p>
          <Link to="/dashboard" className="text-brok-mid text-sm font-medium hover:underline">
            Torna alla dashboard
          </Link>
        </div>
      </div>
    );
  }

  const totalAmount = Number(project.total_amount);
  const brokFee = calcBrokFee(totalAmount);
  const stripeFee = totalAmount * 0.012;
  const isLead = me?.id === project.lead_id;
  const activeMembers = project.team_members.filter(
    (m) => (m.membership_status || 'active') === 'active',
  );

  return (
    <div className="min-h-screen">
      <div className="max-w-lg mx-auto px-4 py-6 lg:py-10 space-y-5">
        {/* Header */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-brok-muted hover:text-brok-inverse hover:bg-white/10 transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-brok-mid shrink-0" />
              <h1 className="text-lg font-bold text-brok-inverse truncate">Split Veloce</h1>
            </div>
            <p className="text-xs text-brok-muted">
              {new Date(project.created_at).toLocaleDateString('it-IT', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </p>
          </div>
          <span
            className={`shrink-0 inline-flex px-3 py-1 rounded-full text-xs font-medium ${statusStyles[project.status] || statusStyles.draft}`}
          >
            {statusLabels[project.status] || project.status}
          </span>
        </div>

        {/* Amount hero */}
        <div className="glass-card p-6 text-center">
          <p className="text-sm text-brok-muted mb-1">Importo totale</p>
          <p className="text-3xl font-bold text-brok-inverse">€{fmtEuro(totalAmount)}</p>
          {project.client_name && (
            <p className="text-sm text-brok-muted mt-2">
              Cliente: <span className="text-brok-inverse">{project.client_name}</span>
            </p>
          )}
        </div>

        {/* Payment link */}
        {project.payment_link ? (
          <div className="glass-card p-4 space-y-3">
            <h3 className="text-sm font-semibold text-brok-inverse">Link di pagamento</h3>
            <div className="flex items-center gap-2">
              <div className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2">
                <p className="text-sm text-brok-inverse truncate">{project.payment_link}</p>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="shrink-0 glass-btn-primary px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copiato' : 'Copia'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => window.open(project.payment_link!, '_blank')}
              className="w-full glass-btn px-4 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-1.5"
            >
              <ArrowUpRight className="w-4 h-4" />
              Apri link
            </button>
          </div>
        ) : project.status === 'draft' && isLead ? (
          <div className="glass-card p-4">
            <button
              type="button"
              onClick={handleGenerateLink}
              disabled={generatingLink}
              className="w-full glass-btn-primary px-4 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {generatingLink ? (
                <span className="animate-pulse">Generazione in corso...</span>
              ) : (
                <>
                  <Zap className="w-4 h-4" />
                  Genera link di pagamento
                </>
              )}
            </button>
          </div>
        ) : null}

        {/* Split breakdown */}
        <div className="glass-card p-5 space-y-3">
          <h3 className="text-sm font-semibold text-brok-inverse">Suddivisione</h3>
          <div className="space-y-2.5">
            {activeMembers.map((m) => {
              const pct = Number(m.percentage);
              const memberAmount = totalAmount * (pct / 100);
              return (
                <div key={m.id} className="flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-full glass-avatar-placeholder flex items-center justify-center text-[10px] font-semibold text-brok-mid shrink-0">
                      {(m.user_name || m.invited_email || m.role || '?').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-brok-inverse truncate">
                        {m.user_name || m.invited_email || m.role || 'Membro'}
                        {m.user_id === me?.id && (
                          <span className="text-brok-muted text-xs ml-1">(Tu)</span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-3">
                    <p className="text-sm font-semibold text-brok-inverse">
                      €{fmtEuro(memberAmount)}
                    </p>
                    <p className="text-[11px] text-brok-muted">{pct}%</p>
                  </div>
                </div>
              );
            })}
          </div>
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

        {error && (
          <div className="glass-card p-3 text-sm text-red-400 border-red-500/30 bg-red-500/10">
            {error}
          </div>
        )}

        {/* Actions */}
        {isLead && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={handlePromote}
              disabled={promoting}
              className="w-full glass-btn px-4 py-3 rounded-xl text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <FolderOpen className="w-4 h-4" />
              {promoting ? 'Conversione...' : 'Converti in Progetto completo'}
            </button>

            {project.status === 'active' && (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="w-full glass-btn px-4 py-2.5 rounded-xl text-sm font-medium flex items-center justify-center gap-2 text-amber-400 hover:bg-amber-500/10"
              >
                <XCircle className="w-4 h-4" />
                Annulla split
              </button>
            )}

            {(project.status === 'draft' || project.status === 'cancelled') && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full glass-btn px-4 py-2.5 rounded-xl text-sm font-medium flex items-center justify-center gap-2 text-red-400 hover:bg-red-500/10"
              >
                <Trash2 className="w-4 h-4" />
                Elimina split
              </button>
            )}
          </div>
        )}

        <ConfirmModal
          open={confirmDelete}
          title="Elimina split"
          message={
            <>
              Sei sicuro di voler eliminare questo split?
              <br />
              <span className="text-red-400/90">Questa azione è irreversibile.</span>
            </>
          }
          confirmLabel="Elimina"
          variant="danger"
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(false)}
          loading={actionLoading}
        />

        <ConfirmModal
          open={confirmCancel}
          title="Annulla split"
          message={<>Il link di pagamento verrà disattivato. Vuoi procedere?</>}
          confirmLabel="Annulla split"
          cancelLabel="Indietro"
          variant="warning"
          onConfirm={handleCancel}
          onCancel={() => setConfirmCancel(false)}
          loading={actionLoading}
        />
      </div>
    </div>
  );
}
