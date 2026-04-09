import { useCallback, useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Users,
  User,
  Plus,
  Pencil,
  Trash2,
  X,
  LayoutDashboard,
  FolderOpen,
  Clock,
  ScrollText,
  Zap,
} from 'lucide-react';
import { isGrossOverPositionBudget, isValidOptionalEmail } from '../utils/validation';
import {
  getProject,
  getFeeBreakdown,
  createPaymentLink,
  updateProject,
  updateTeamMember,
  removeTeamMember,
  getMe,
  searchProfessionalsForTeam,
  createProjectInvitation,
  acceptCounterInvitation,
  revokeProjectInvitation,
} from '../services/api';
import PaymentLink from '../components/PaymentLink';
import ReceiptPreview from '../components/ReceiptPreview';
import ProjectDocumentsTab from '../components/documents/ProjectDocumentsTab';
import ProjectTimeline from '../components/timeline/ProjectTimeline';
import ProjectAudit from '../components/timeline/ProjectAudit';
import InviteOfferDurationSelect, {
  DEFAULT_OFFER_VALID_DAYS,
} from '../components/InviteOfferDurationSelect';
import type {
  Project,
  FeeBreakdownResponse,
  TeamMember,
  ProjectInvitationBrief,
  PositionSlotBrief,
} from '../types';
import type { UserSearchProfessionalItem } from '../types';

const statusLabels: Record<string, string> = {
  draft: 'Bozza',
  active: 'Attivo',
  paid: 'Pagato',
  cancelled: 'Annullato',
  failed: 'Fallito',
};

function slotLabelForInvite(
  inv: ProjectInvitationBrief,
  slots: PositionSlotBrief[] | undefined
): string | null {
  if (!inv.position_slot_id || !slots?.length) return null;
  const s = slots.find((x) => x.id === inv.position_slot_id);
  if (!s) return null;
  return s.specific_role ? `${s.macro_category} — ${s.specific_role}` : s.macro_category;
}

const statusStyles: Record<string, string> = {
  draft: 'bg-white/10 text-brok-muted border-white/20',
  active: 'bg-brok/20 text-brok-inverse border-brok/40',
  paid: 'bg-brok/30 text-brok border-brok/50',
  cancelled: 'bg-white/5 text-brok-muted border-white/10',
  failed: 'bg-red-500/20 text-red-400 border-red-500/30',
};

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [feeBreakdown, setFeeBreakdown] = useState<FeeBreakdownResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [generatingLink, setGeneratingLink] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [stripeStatus, setStripeStatus] = useState<string | null>(null);
  const [editingProject, setEditingProject] = useState(false);
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    total_amount: '',
    client_name: '',
    client_email: '',
  });
  const [showAddMember, setShowAddMember] = useState(false);
  const [addSearchQuery, setAddSearchQuery] = useState('');
  const [addSearchResults, setAddSearchResults] = useState<UserSearchProfessionalItem[]>([]);
  const [addSearching, setAddSearching] = useState(false);
  const [addingMember, setAddingMember] = useState<string | null>(null);
  const [addPct, setAddPct] = useState('20');
  const [addInviteSlotId, setAddInviteSlotId] = useState<string>('');
  const [addGrossEur, setAddGrossEur] = useState('');
  const [inviteOfferDays, setInviteOfferDays] = useState(DEFAULT_OFFER_VALID_DAYS);
  const [removeConfirm, setRemoveConfirm] = useState<string | null>(null);
  const [acceptingCounter, setAcceptingCounter] = useState<string | null>(null);
  const [revokingInvite, setRevokingInvite] = useState<string | null>(null);
  const [editMemberId, setEditMemberId] = useState<string | null>(null);
  const [editMemberPct, setEditMemberPct] = useState('');
  const [projectTab, setProjectTab] = useState<'detail' | 'team' | 'documents' | 'timeline' | 'audit'>('detail');

  const loadProject = useCallback(() => {
    if (!id) return;
    getProject(id).then(setProject).catch(() => setError('Progetto non trovato'));
  }, [id]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getProject(id)
      .then(setProject)
      .catch(() => setError('Progetto non trovato'))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    getMe()
      .then((u) => {
        setCurrentUserId(u.id);
        setStripeStatus(u.stripe_account_status);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!id || !project || project.status !== 'draft') return;
    getFeeBreakdown(id)
      .then(setFeeBreakdown)
      .catch(() => setFeeBreakdown(null));
  }, [id, project?.id, project?.status]);

  useEffect(() => {
    if (!addSearchQuery.trim()) {
      setAddSearchResults([]);
      return;
    }
    const t = setTimeout(async () => {
      setAddSearching(true);
      try {
        const items = await searchProfessionalsForTeam(addSearchQuery);
        setAddSearchResults(items);
      } catch {
        setAddSearchResults([]);
      } finally {
        setAddSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [addSearchQuery]);

  useEffect(() => {
    if (!showAddMember) {
      setAddInviteSlotId('');
      setAddGrossEur('');
      return;
    }
    const open = (project?.position_slots ?? []).filter((s) => s.status === 'open');
    if (open.length === 0) {
      setAddInviteSlotId('');
      return;
    }
    setAddInviteSlotId((prev) => (open.some((s) => s.id === prev) ? prev : open[0].id));
    setAddGrossEur('');
  }, [showAddMember, project?.position_slots]);

  const handleGenerateLink = async () => {
    if (!id) return;
    setGeneratingLink(true);
    setError('');
    try {
      const { payment_link } = await createPaymentLink(id);
      if (payment_link) {
        setProject((p) => (p ? { ...p, payment_link, status: 'active' } : null));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore');
    } finally {
      setGeneratingLink(false);
    }
  };

  const handleSaveProject = async () => {
    if (!id || !project) return;
    const amount = parseFloat(editForm.total_amount.replace(',', '.'));
    if (isNaN(amount) || amount <= 0) {
      setError('Importo non valido');
      return;
    }
    if (!isValidOptionalEmail(editForm.client_email)) {
      setError('Email cliente: inserisci un indirizzo valido o lascia vuoto.');
      return;
    }
    setError('');
    try {
      const updated = await updateProject(id, {
        title: editForm.title.trim(),
        description: editForm.description?.trim() || undefined,
        total_amount: amount,
        client_name: editForm.client_name?.trim() || undefined,
        client_email: editForm.client_email?.trim() || undefined,
      });
      setProject(updated);
      setEditingProject(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore');
    }
  };

  const startEditProject = () => {
    if (!project) return;
    setEditForm({
      title: project.title,
      description: project.description || '',
      total_amount: String(project.total_amount),
      client_name: project.client_name || '',
      client_email: project.client_email || '',
    });
    setEditingProject(true);
  };

  const teamMembersList = project?.team_members ?? [];
  const chiefMember = teamMembersList.find((m) => m.user_id === project?.lead_id);
  const collaborators = teamMembersList.filter((m) => m.user_id !== project?.lead_id);
  const chiefPct = Number(chiefMember?.percentage ?? 0);
  const availablePct = chiefPct;
  const openPositionSlots = (project?.position_slots ?? []).filter((s) => s.status === 'open');
  const selectedInviteSlot = openPositionSlots.find((s) => s.id === addInviteSlotId);
  const grossInviteNum = parseFloat(addGrossEur.replace(',', '.')) || 0;
  const pctInviteNum = parseInt(addPct, 10) || 0;
  const grossInviteOverMax =
    Boolean(project && selectedInviteSlot) &&
    grossInviteNum > 0 &&
    isGrossOverPositionBudget(
      addGrossEur,
      Number(project!.total_amount),
      Number(selectedInviteSlot!.percentage)
    );
  const inviteFormValid =
    !grossInviteOverMax &&
    (openPositionSlots.length > 0 && selectedInviteSlot
      ? grossInviteNum > 0 ||
        (pctInviteNum >= 1 &&
          pctInviteNum <= Math.floor(Number(selectedInviteSlot.percentage)))
      : openPositionSlots.length === 0
        ? pctInviteNum >= 1 && pctInviteNum <= Math.floor(availablePct)
        : false);

  const handleAddMember = async (p: UserSearchProfessionalItem) => {
    if (!id || !project) return;
    setAddingMember(p.user_id);
    setError('');
    try {
      const openSlots = (project.position_slots ?? []).filter((s) => s.status === 'open');
      const slot = openSlots.find((s) => s.id === addInviteSlotId);

      if (openSlots.length > 0 && slot) {
        const gross = parseFloat(addGrossEur.replace(',', '.')) || 0;
        const roleHint =
          (p.profession || slot.specific_role || slot.macro_category || '').slice(0, 100) || undefined;
        if (gross > 0) {
          if (
            isGrossOverPositionBudget(
              addGrossEur,
              Number(project.total_amount),
              Number(slot.percentage)
            )
          ) {
            setError('Importo oltre il budget massimo previsto per la posizione.');
            return;
          }
          await createProjectInvitation(id, {
            invited_user_id: p.user_id,
            proposed_gross_amount: gross,
            role: roleHint,
            position_slot_id: slot.id,
            offer_valid_days: inviteOfferDays,
          });
        } else {
          const slotPct = Math.floor(Number(slot.percentage));
          const pct = Math.min(Math.max(1, parseInt(addPct, 10) || 0), slotPct);
          if (pct <= 0 || pct > slotPct) {
            setError('Percentuale non valida per questa posizione');
            return;
          }
          await createProjectInvitation(id, {
            invited_user_id: p.user_id,
            proposed_percentage: pct,
            role: roleHint,
            position_slot_id: slot.id,
            offer_valid_days: inviteOfferDays,
          });
        }
      } else {
        const pct = Math.min(Math.max(1, parseInt(addPct, 10) || 0), Math.floor(availablePct));
        if (pct > availablePct || pct <= 0) return;
        if (chiefMember && chiefPct > pct) {
          await updateTeamMember(id, chiefMember.id, {
            percentage: chiefPct - pct,
            role: chiefMember.role || undefined,
          });
        }
        await createProjectInvitation(id, {
          invited_user_id: p.user_id,
          proposed_percentage: pct,
          role: p.profession || undefined,
          offer_valid_days: inviteOfferDays,
        });
      }
      loadProject();
      setShowAddMember(false);
      setAddSearchQuery('');
      setAddSearchResults([]);
      setAddGrossEur('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore aggiunta');
    } finally {
      setAddingMember(null);
    }
  };

  const handleRevokeInvite = async (invitationId: string) => {
    if (!id) return;
    setRevokingInvite(invitationId);
    setError('');
    try {
      await revokeProjectInvitation(id, invitationId);
      loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore');
    } finally {
      setRevokingInvite(null);
    }
  };

  const handleAcceptCounter = async (invitationId: string) => {
    if (!id) return;
    setAcceptingCounter(invitationId);
    setError('');
    try {
      await acceptCounterInvitation(invitationId);
      loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore');
    } finally {
      setAcceptingCounter(null);
    }
  };

  const handleRemoveMember = async (member: TeamMember) => {
    if (!id || !project || member.user_id === project.lead_id) return;
    setError('');
    try {
      await removeTeamMember(id, member.id);
      if (chiefMember) {
        await updateTeamMember(id, chiefMember.id, {
          percentage: chiefPct + member.percentage,
          role: chiefMember.role || undefined,
        });
      }
      loadProject();
      setRemoveConfirm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore rimozione');
    }
  };

  const handleUpdateMemberPct = async (member: TeamMember, newPct: number) => {
    if (!id || !project || !chiefMember) return;
    if (member.user_id === project.lead_id) return;
    const othersExceptThis = collaborators
      .filter((c) => c.id !== member.id)
      .reduce((s, c) => s + Number(c.percentage ?? 0), 0);
    const maxForMember = 100 - chiefPct - othersExceptThis;
    const clamped = Math.min(Math.max(0, newPct), Math.max(0, maxForMember));
    const newChiefPct = 100 - clamped - othersExceptThis;
    setError('');
    try {
      await updateTeamMember(id, member.id, {
        percentage: clamped,
        role: member.role || undefined,
      });
      await updateTeamMember(id, chiefMember.id, {
        percentage: newChiefPct,
        role: chiefMember.role || undefined,
      });
      loadProject();
      setEditMemberId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore aggiornamento');
    }
  };

  const teamUserIds = new Set((project?.team_members ?? []).filter((m) => m.user_id).map((m) => m.user_id!));

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-2 border-brok border-t-transparent rounded-full animate-spin" />
          <p className="text-brok-inverse font-medium">Caricamento progetto...</p>
        </div>
      </div>
    );
  }
  if (error && !project) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="glass-card border-red-500/35 p-8 text-center">
          <p className="text-red-400 font-medium">{error}</p>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 mt-4 text-brok font-medium hover:text-brok-hover"
          >
            <ArrowLeft className="w-4 h-4" />
            Torna alla Dashboard
          </Link>
        </div>
      </div>
    );
  }
  if (!project) {
    navigate('/dashboard', { replace: true });
    return null;
  }

  const teamMembers = project.team_members ?? [];
  const totalPct = teamMembers.reduce((acc, m) => acc + Number(m.percentage ?? 0), 0);
  const pendingInvites = (project.team_invitations ?? []).filter(
    (i: ProjectInvitationBrief) => i.status === 'pending' || i.status === 'countered'
  );
  const canGenerateLink =
    project.status === 'draft' &&
    Math.abs(totalPct - 100) < 0.01 &&
    pendingInvites.length === 0 &&
    stripeStatus === 'active';
  const isLead = currentUserId === project.lead_id;

  return (
    <div className="min-h-screen">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 text-brok-muted hover:text-brok text-sm font-medium mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Dashboard
        </Link>

        {project.is_express && (
          <div className="glass-card p-3 mb-4 flex items-center justify-between gap-3 border-brok/30 bg-brok/10">
            <p className="text-sm text-brok-mid flex items-center gap-2">
              <Zap className="w-4 h-4 shrink-0" />
              Questo è uno Split Veloce (vista progetto completa).
            </p>
            <Link
              to={`/express/${project.id}`}
              className="shrink-0 text-xs font-medium text-brok-mid hover:underline"
            >
              Vista express
            </Link>
          </div>
        )}

        {/* Hero card */}
        <div className="glass-card shadow-lg shadow-black/20 overflow-hidden mb-6">
          <div className="p-6 md:p-8 bg-gradient-to-br from-brok/20 to-brok-surface2">
            {!editingProject ? (
              <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                <div>
                  <h1 className="text-2xl md:text-3xl font-bold text-brok-inverse">{project.title}</h1>
                  <span
                    className={`inline-flex mt-3 px-3 py-1 rounded-full text-xs font-semibold border ${
                      statusStyles[project.status] ?? statusStyles.draft
                    }`}
                  >
                    {statusLabels[project.status] || project.status}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-2xl font-bold text-brok-inverse">
                    €{project.total_amount.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                  </div>
                  {project.status === 'draft' && isLead && (
                    <button
                      type="button"
                      onClick={startEditProject}
                      className="p-2 rounded-lg border border-white/20 text-brok-muted hover:text-brok-inverse hover:bg-white/5"
                      aria-label="Modifica"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <h2 className="font-semibold text-brok-inverse">Modifica progetto</h2>
                  <button
                    type="button"
                    onClick={() => setEditingProject(false)}
                    className="p-1 text-brok-muted hover:text-brok-inverse"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div>
                  <label className="block text-sm text-brok-muted mb-1">Titolo</label>
                  <input
                    type="text"
                    value={editForm.title}
                    onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                    className="glass-field w-full py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm text-brok-muted mb-1">Descrizione</label>
                  <textarea
                    value={editForm.description}
                    onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
                    rows={2}
                    className="glass-field w-full py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm text-brok-muted mb-1">Importo totale (€)</label>
                  <input
                    type="text"
                    value={editForm.total_amount}
                    onChange={(e) =>
                      setEditForm((f) => ({
                        ...f,
                        total_amount: e.target.value.replace(/[^0-9,.]/g, ''),
                      }))
                    }
                    className="glass-field w-full py-2"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-brok-muted mb-1">Cliente</label>
                    <input
                      type="text"
                      value={editForm.client_name}
                      onChange={(e) => setEditForm((f) => ({ ...f, client_name: e.target.value }))}
                      className="glass-field w-full py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-sm text-brok-muted mb-1">Email cliente</label>
                    <input
                      type="email"
                      value={editForm.client_email}
                      onChange={(e) => setEditForm((f) => ({ ...f, client_email: e.target.value }))}
                      className="glass-field w-full py-2"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSaveProject}
                  className="py-2 px-4 bg-brok text-white font-medium rounded-lg hover:bg-brok-hover"
                >
                  Salva modifiche
                </button>
              </div>
            )}
            {!editingProject && project.description && (
              <p className="mt-4 text-brok-muted leading-relaxed">{project.description}</p>
            )}
          </div>
        </div>

        <div className="brok-tab-bar mb-6 flex-wrap">
          {(
            [
              { id: 'detail' as const, label: 'Dettaglio', icon: LayoutDashboard },
              { id: 'team' as const, label: 'Team', icon: Users },
              { id: 'documents' as const, label: 'Documenti', icon: FolderOpen },
              { id: 'timeline' as const, label: 'Timeline', icon: Clock },
              { id: 'audit' as const, label: 'Audit', icon: ScrollText },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = projectTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setProjectTab(tab.id)}
                className={`inline-flex items-center gap-2 ${active ? 'brok-tab-active' : 'brok-tab'}`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {projectTab === 'detail' && (
              <>
            {/* Cliente */}
            {(project.client_name || project.client_email) && (
              <div className="glass-card p-4 shadow-lg shadow-black/10">
                <div className="flex items-center gap-2 mb-2">
                  <User className="w-5 h-5 text-brok" />
                  <h2 className="font-semibold text-brok-inverse">Cliente</h2>
                </div>
                <p className="text-brok-inverse font-medium">{project.client_name || '-'}</p>
                {project.client_email && (
                  <p className="text-sm text-brok-muted">{project.client_email}</p>
                )}
              </div>
            )}

            {feeBreakdown && project.status === 'draft' && (
              <ReceiptPreview feeBreakdown={feeBreakdown} />
            )}
              </>
            )}

            {projectTab === 'team' && (
            <div className="glass-card overflow-hidden shadow-lg shadow-black/10">
              <div className="flex items-center justify-between p-4 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-brok" />
                  <h2 className="font-semibold text-brok-inverse">
                    Team ({project.team_members.length} membri)
                  </h2>
                </div>
                {project.status === 'draft' && isLead && availablePct > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAddMember(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-brok border border-brok rounded-lg hover:bg-brok/20"
                  >
                    <Plus className="w-4 h-4" />
                    Aggiungi
                  </button>
                )}
              </div>
              <ul className="divide-y divide-white/10">
                {project.team_members.map((m) => {
                  const isChief = m.user_id === project.lead_id;
                  const isEditing = editMemberId === m.id;
                  return (
                    <li
                      key={m.id}
                      className="flex justify-between items-center p-4 hover:bg-white/5 transition"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-brok/30 flex items-center justify-center text-brok font-semibold">
                          {(m.user_name || m.invited_email || 'U').charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-medium text-brok-inverse">
                            {m.user_name || m.invited_email || 'Utente'}
                            {isChief && (
                              <span className="ml-2 text-xs text-brok-muted">(capofila)</span>
                            )}
                          </p>
                          {m.role && <p className="text-sm text-brok-muted">{m.role}</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        {isEditing ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={editMemberPct}
                              onChange={(e) => setEditMemberPct(e.target.value)}
                              className="glass-field w-16 py-1 px-2 text-sm rounded-md"
                            />
                            <span className="text-brok-muted">%</span>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateMemberPct(m, parseInt(editMemberPct, 10) || 0)
                              }
                              className="text-sm text-brok hover:underline"
                            >
                              OK
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditMemberId(null)}
                              className="text-brok-muted hover:text-brok-inverse"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <p className="font-semibold text-brok">{m.percentage}%</p>
                            {m.amount != null && (
                              <p className="text-sm text-brok-muted">
                                €{m.amount.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                              </p>
                            )}
                            {project.status === 'draft' && isLead && !isChief && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditMemberId(m.id);
                                    setEditMemberPct(String(m.percentage));
                                  }}
                                  className="p-1.5 rounded text-brok-muted hover:text-brok hover:bg-white/5"
                                  aria-label="Modifica %"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                {removeConfirm === m.id ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveMember(m)}
                                      className="text-xs px-2 py-1 rounded bg-red-500/30 text-red-400 hover:bg-red-500/50"
                                    >
                                      Conferma
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setRemoveConfirm(null)}
                                      className="text-xs text-brok-muted"
                                    >
                                      Annulla
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setRemoveConfirm(m.id)}
                                    className="p-1.5 rounded text-brok-muted hover:text-red-400 hover:bg-red-500/10"
                                    aria-label="Rimuovi"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {isLead && pendingInvites.length > 0 && (
                <div className="border-t border-white/10 px-4 py-3 bg-white/5">
                  <p className="text-xs font-medium text-brok-muted mb-2">Inviti in sospeso</p>
                  <ul className="space-y-2">
                    {pendingInvites.map((inv) => {
                      const slotLab = slotLabelForInvite(inv, project.position_slots);
                      return (
                      <li
                        key={inv.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-sm text-brok-inverse"
                      >
                        <span>
                          {inv.invited_user_name}
                          {slotLab && (
                            <span className="block text-xs text-brok-muted font-normal mt-0.5">
                              {slotLab}
                            </span>
                          )}
                        </span>
                        <span className="text-brok-muted text-right">
                          {inv.status === 'pending'
                            ? `${inv.proposed_percentage}%`
                            : `${inv.counter_percentage ?? inv.proposed_percentage}% (controproposta)`}
                          {inv.proposed_amount != null && (
                            <span className="block text-xs">
                              €
                              {Number(inv.proposed_amount).toLocaleString('it-IT', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}{' '}
                              lordo
                            </span>
                          )}
                        </span>
                        {project.status === 'draft' && (
                          <button
                            type="button"
                            disabled={revokingInvite === inv.id}
                            onClick={() => handleRevokeInvite(inv.id)}
                            className="text-xs text-red-400 hover:underline disabled:opacity-50"
                          >
                            {revokingInvite === inv.id ? '...' : 'Revoca'}
                          </button>
                        )}
                      </li>
                    );
                    })}
                  </ul>
                </div>
              )}
            </div>
            )}

            {projectTab === 'documents' && id && (
              <ProjectDocumentsTab
                projectId={id}
                isLead={isLead}
                currentUserId={currentUserId}
              />
            )}

            {projectTab === 'timeline' && id && (
              <ProjectTimeline projectId={id} isLead={isLead} currentUserId={currentUserId} />
            )}

            {projectTab === 'audit' && id && (
              <ProjectAudit projectId={id} />
            )}
          </div>

          {/* Sidebar azioni */}
          <div className="space-y-6">
            {project.status === 'draft' && (
              <div className="glass-card border-l-4 border-l-brok p-5 shadow-lg shadow-black/10">
                <h3 className="font-semibold text-brok-inverse mb-3">Prossimo passo</h3>
                {!canGenerateLink ? (
                  <p className="text-amber-400 text-sm mb-4">
                    {Math.abs(totalPct - 100) >= 0.01
                      ? `Completa il team: la somma deve essere 100% (attuale ${Number(totalPct).toFixed(1)}%).`
                      : pendingInvites.length > 0
                        ? 'Aspetta che tutti i collaboratori accettino gli inviti prima di generare il link.'
                        : stripeStatus !== 'active'
                          ? 'Collega il tuo account Stripe per generare il link di pagamento.'
                          : ''}
                  </p>
                ) : null}
                {error && (
                  <div className="mb-4 p-3 rounded-lg bg-red-500/20 text-red-400 text-sm border border-red-500/30">
                    {error}
                  </div>
                )}
                {isLead &&
                  project.team_invitations?.filter((i) => i.status === 'countered').map((inv) => (
                    <div
                      key={inv.id}
                      className="mb-4 p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-sm"
                    >
                      <p className="text-brok-inverse font-medium">
                        Controproposta: {inv.invited_user_name} chiede il{' '}
                        {inv.counter_percentage != null ? Number(inv.counter_percentage) : '?'}%
                      </p>
                      {inv.response_message && (
                        <p className="text-brok-muted mt-1">&quot;{inv.response_message}&quot;</p>
                      )}
                      <button
                        type="button"
                        disabled={acceptingCounter === inv.id}
                        onClick={() => handleAcceptCounter(inv.id)}
                        className="mt-2 px-3 py-1.5 rounded bg-brok text-white text-xs font-medium"
                      >
                        {acceptingCounter === inv.id ? '...' : 'Accetta controproposta'}
                      </button>
                    </div>
                  ))}
                <button
                  onClick={handleGenerateLink}
                  disabled={!canGenerateLink || generatingLink}
                  className="w-full py-3 px-4 bg-brok text-white font-medium rounded-lg hover:bg-brok-hover disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  {generatingLink ? 'Generazione...' : 'Genera link di pagamento'}
                </button>
              </div>
            )}

            {project.payment_link && (
              <PaymentLink url={project.payment_link} projectTitle={project.title} />
            )}

            {project.status === 'paid' && (
              <div className="p-5 rounded-xl bg-brok/20 text-brok-inverse border border-brok/40">
                <p className="font-semibold flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-brok" />
                  Pagamento completato
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal Aggiungi membro */}
      {showAddMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center glass-scrim p-4">
          <div className="brok-panel shadow-2xl max-w-md w-full max-h-[85vh] overflow-hidden flex flex-col">
            <div className="p-4 border-b border-white/10 flex justify-between items-center">
              <h3 className="font-semibold text-brok-inverse">Aggiungi collaboratore</h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddMember(false);
                  setAddSearchQuery('');
                  setAddSearchResults([]);
                  setAddGrossEur('');
                  setInviteOfferDays(DEFAULT_OFFER_VALID_DAYS);
                }}
                className="p-1 text-brok-muted hover:text-brok-inverse"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 border-b border-white/10 space-y-3">
              {openPositionSlots.length > 0 ? (
                <>
                  <div>
                    <label className="block text-xs text-brok-muted mb-1">Posizione aperta</label>
                    <select
                      value={addInviteSlotId}
                      onChange={(e) => {
                        setAddInviteSlotId(e.target.value);
                        setAddGrossEur('');
                      }}
                      className="glass-field w-full py-2 text-sm"
                    >
                      {openPositionSlots.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.macro_category}
                          {s.specific_role ? ` — ${s.specific_role}` : ''} ({Number(s.percentage)}%)
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="text-xs text-brok-muted">
                    Invio singolo: ogni proposta parte al click su Aggiungi. Stessa figura, candidati diversi: importi
                    personalizzabili.
                  </p>
                  <div>
                    <label className="block text-xs text-brok-muted mb-1">
                      Importo lordo € (opzionale — se vuoto usa la % sotto)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={addGrossEur}
                      aria-invalid={grossInviteOverMax}
                      onChange={(e) => setAddGrossEur(e.target.value.replace(/[^0-9,.]/g, ''))}
                      placeholder="Es. 3500"
                      className={`glass-field w-full py-2 text-sm ${
                        grossInviteOverMax ? 'ring-2 ring-red-500/50' : ''
                      }`}
                    />
                    {grossInviteOverMax && project && selectedInviteSlot && (
                      <p className="mt-1 text-xs text-red-400" role="alert">
                        Supera il massimale della posizione (max ca. €
                        {(
                          (Number(project.total_amount) * Number(selectedInviteSlot.percentage)) /
                          100
                        ).toLocaleString('it-IT', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                        ).
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-brok-muted whitespace-nowrap">oppure % (max posizione)</span>
                    <input
                      type="number"
                      min={1}
                      max={
                        selectedInviteSlot
                          ? Math.floor(Number(selectedInviteSlot.percentage))
                          : 100
                      }
                      value={addPct}
                      onChange={(e) => setAddPct(e.target.value)}
                      className="glass-field w-20 py-2 px-2 text-center rounded-lg"
                    />
                    <span className="text-brok-muted">%</span>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm text-brok-muted mb-2">
                    Percentuale disponibile (capofila): {Math.floor(availablePct)}%
                  </p>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="number"
                      min={1}
                      max={Math.floor(availablePct)}
                      value={addPct}
                      onChange={(e) => setAddPct(e.target.value)}
                      className="glass-field w-20 py-2 px-2 text-center rounded-lg"
                    />
                    <span className="flex items-center text-brok-muted">%</span>
                  </div>
                </>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={addSearchQuery}
                  onChange={(e) => setAddSearchQuery(e.target.value)}
                  placeholder="Cerca per nome, skill..."
                  className="glass-field flex-1 py-2 rounded-lg"
                />
              </div>
              <InviteOfferDurationSelect
                id="project-detail-offer-days"
                value={inviteOfferDays}
                onChange={setInviteOfferDays}
              />
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {addSearching && (
                <p className="text-sm text-brok-muted py-4 text-center">Ricerca...</p>
              )}
              {!addSearchQuery.trim() && (
                <p className="text-sm text-brok-muted py-4 text-center">
                  Digita per cercare un professionista
                </p>
              )}
              {addSearchQuery.trim() && !addSearching && addSearchResults.length === 0 && (
                <p className="text-sm text-brok-muted py-4 text-center">
                  Nessun risultato
                </p>
              )}
              <div className="space-y-2">
                {addSearchResults
                  .filter((p) => p.user_id !== project.lead_id && !teamUserIds.has(p.user_id))
                  .slice(0, 10)
                  .map((p) => (
                    <div
                      key={p.user_id}
                      className="flex items-center justify-between p-3 rounded-lg border border-white/10 hover:bg-white/5"
                    >
                      <div>
                        <p className="font-medium text-brok-inverse">{p.full_name}</p>
                        {p.profession && (
                          <p className="text-sm text-brok-muted">{p.profession}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddMember(p)}
                        disabled={addingMember !== null || !inviteFormValid}
                        className="px-4 py-2 bg-brok text-white text-sm font-medium rounded-lg hover:bg-brok-hover disabled:opacity-50"
                      >
                        {addingMember === p.user_id ? '...' : 'Aggiungi'}
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
