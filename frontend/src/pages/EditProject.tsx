import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import {
  getProject,
  updateProject,
  getMe,
  getMyProfile,
  addTeamMember,
  createProjectInvitation,
  updateTeamMember,
  removeTeamMember,
} from '../services/api';
import TeamBuilder from '../components/TeamBuilder';
import InviteOfferDurationSelect, {
  DEFAULT_OFFER_VALID_DAYS,
} from '../components/InviteOfferDurationSelect';
import type { TeamBuilderMember, TeamMember } from '../types';
import { EMAIL_HINT, isValidOptionalEmail } from '../utils/validation';

type MemberWithId = TeamBuilderMember & { serverId?: string };

export default function EditProject() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientEmailError, setClientEmailError] = useState('');
  const [members, setMembers] = useState<MemberWithId[]>([]);
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    full_name: string;
    avatar_url?: string | null;
  } | null>(null);
  const [project, setProject] = useState<{
    status: string;
    lead_id: string;
    team_members: TeamMember[];
  } | null>(null);
  const [inviteOfferDays, setInviteOfferDays] = useState(DEFAULT_OFFER_VALID_DAYS);

  const isDraft = project?.status === 'draft';
  const isActive = project?.status === 'active';

  useEffect(() => {
    if (!id) return;
    Promise.all([
      getProject(id),
      getMe(),
      getMyProfile().catch(() => null),
    ])
      .then(([proj, me, profile]) => {
        setProject(proj);
        setTitle(proj.title);
        setDescription(proj.description || '');
        setTotalAmount(String(proj.total_amount));
        setClientName(proj.client_name || '');
        setClientEmail(proj.client_email || '');
        setCurrentUser({
          id: me.id,
          full_name: me.full_name,
          avatar_url: profile?.avatar_url ?? null,
        });
        const leadId = proj.lead_id;
        const teamAsMembers: MemberWithId[] = proj.team_members
          .filter((m) => m.user_id !== leadId)
          .map((m) => ({
            user_id: m.user_id ?? undefined,
            full_name: m.user_name || m.invited_email || 'Utente',
            email: m.invited_email || undefined,
            percentage: m.percentage,
            role: m.role || '',
            serverId: m.id,
          }));
        setMembers(teamAsMembers);
      })
      .catch(() => setError('Progetto non trovato'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleSave = async () => {
    if (!id || !project) return;
    setError('');
    const amount = parseFloat(totalAmount.replace(',', '.')) || 0;
    if (amount <= 0 && isDraft) {
      setError('Importo non valido');
      return;
    }
    if (!title.trim()) {
      setError('Inserisci un titolo');
      return;
    }
    if (!isValidOptionalEmail(clientEmail)) {
      setClientEmailError(EMAIL_HINT);
      setError('Email cliente: formato non valido.');
      return;
    }
    setClientEmailError('');
    if (isDraft) {
      const totalPct = members.reduce((acc, m) => acc + m.percentage, 0);
      if (totalPct > 100) {
        setError('La somma delle percentuali non può superare 100%');
        return;
      }
    }
    setSaving(true);
    try {
      await updateProject(id, {
        title: title.trim(),
        description: description?.trim() || undefined,
        ...(isDraft ? { total_amount: amount } : {}),
        client_name: clientName?.trim() || undefined,
        client_email: clientEmail?.trim() || undefined,
      });

      if (isDraft) {
        const leadId = project.lead_id;
        const serverMembers = project.team_members.filter((m) => m.user_id !== leadId);
        for (const m of serverMembers) {
          const desired = members.find(
            (d) =>
              (d.user_id && d.user_id === m.user_id) ||
              (m.invited_email && d.email === m.invited_email)
          );
          if (!desired) {
            await removeTeamMember(id, m.id);
          } else if (
            Math.abs(desired.percentage - m.percentage) > 0.01 ||
            (desired.role || '') !== (m.role || '')
          ) {
            await updateTeamMember(id, m.id, {
              percentage: desired.percentage,
              role: desired.role?.trim() || undefined,
            });
          }
        }
        const chiefMember = project.team_members.find((m) => m.user_id === leadId);
        if (chiefMember) {
          const collabSum = members.reduce((a, m) => a + m.percentage, 0);
          const chiefPct = Math.max(0, 100 - collabSum);
          if (Math.abs(chiefPct - chiefMember.percentage) > 0.01) {
            await updateTeamMember(id, chiefMember.id, {
              percentage: chiefPct,
              role: chiefMember.role || undefined,
            });
          }
        }
        for (const d of members) {
          const exists = serverMembers.some(
            (m) =>
              (d.user_id && m.user_id === d.user_id) ||
              (d.email && m.invited_email === d.email)
          );
          if (!exists && (d.user_id || d.email) && d.percentage > 0) {
            if (d.user_id) {
              await createProjectInvitation(id, {
                invited_user_id: d.user_id,
                proposed_percentage: d.percentage,
                role: d.role?.trim() || undefined,
                offer_valid_days: inviteOfferDays,
              });
            } else {
              await addTeamMember(id, {
                email: d.email!.trim(),
                percentage: d.percentage,
                role: d.role?.trim() || undefined,
              });
            }
          }
        }
      }
      navigate(`/projects/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center">
        <div className="animate-pulse text-brok-muted">Caricamento...</div>
      </div>
    );
  }
  if (error && !project) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <p className="text-red-400">{error}</p>
        <Link to="/dashboard" className="text-brok hover:underline mt-2 inline-flex items-center gap-2">
          <ArrowLeft className="w-4 h-4" />
          Dashboard
        </Link>
      </div>
    );
  }
  if (!project || (project.status !== 'draft' && project.status !== 'active')) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <p className="text-amber-400">Questo progetto non è modificabile.</p>
        <Link to="/dashboard" className="text-brok hover:underline mt-2 inline-flex items-center gap-2">
          <ArrowLeft className="w-4 h-4" />
          Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="max-w-6xl mx-auto px-4 py-8">
        <Link
          to={`/projects/${id}`}
          className="inline-flex items-center gap-2 text-brok-muted hover:text-brok text-sm font-medium mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Torna al progetto
        </Link>
        <h1 className="text-2xl font-bold text-brok-inverse mb-6">
          {isActive ? 'Modifica dettagli' : 'Modifica progetto'}
        </h1>

        {isActive && (
          <p className="mb-6 text-sm text-brok-muted">
            Per i progetti attivi puoi modificare solo titolo, descrizione e dati cliente. Importo e team non sono modificabili.
          </p>
        )}

        <div className="space-y-6">
          <div className="glass-card border-l-4 border-l-brok p-6">
            <h2 className="font-semibold text-brok-inverse mb-4">Dati progetto</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-brok-inverse mb-1">Titolo</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="glass-field w-full py-2"
                  placeholder="Es. Sito web aziendale"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-brok-inverse mb-1">Descrizione</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  className="glass-field w-full py-2"
                />
              </div>
              {isDraft && (
                <div>
                  <label className="block text-sm font-medium text-brok-inverse mb-1">
                    Importo totale (€)
                  </label>
                  <input
                    type="text"
                    value={totalAmount}
                    onChange={(e) =>
                      setTotalAmount(e.target.value.replace(/[^0-9,.]/g, ''))
                    }
                    className="glass-field w-full py-2"
                    placeholder="5000"
                  />
                  <p className="mt-1 text-xs text-brok-muted">
                    Modificare l&apos;importo ricalcolerà le quote del team.
                  </p>
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-brok-inverse mb-1">Cliente</label>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="glass-field w-full py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-brok-inverse mb-1">
                    Email cliente
                  </label>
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

          {isDraft && currentUser && (
            <>
              <InviteOfferDurationSelect
                id="edit-project-offer-days"
                value={inviteOfferDays}
                onChange={setInviteOfferDays}
                className="glass-card border-l-4 border-l-brok p-6"
              />
              <TeamBuilder
                totalAmount={parseFloat(totalAmount.replace(',', '.')) || 0}
                currentUserId={currentUser.id}
                currentUserName={currentUser.full_name}
                currentUserAvatar={currentUser.avatar_url}
                members={members}
                onTeamChange={(next) =>
                  setMembers((prev) =>
                    next.map((n) => {
                      const old = prev.find(
                        (p) =>
                          (n.user_id && p.user_id === n.user_id) ||
                          (n.email && p.email === n.email)
                      );
                      return { ...n, serverId: old?.serverId };
                    })
                  )
                }
              />
            </>
          )}
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-red-500/20 text-red-400 text-sm border border-red-500/30">
            {error}
          </div>
        )}

        <div className="mt-8 flex gap-4">
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-6 py-3 bg-brok text-white font-medium rounded-lg hover:bg-brok-hover disabled:opacity-50"
          >
            {saving ? 'Salvataggio...' : 'Salva modifiche'}
          </button>
          <button
            type="button"
            onClick={() => navigate(`/projects/${id}`)}
            className="px-6 py-3 border border-white/20 text-brok-inverse rounded-lg hover:bg-white/10"
          >
            Annulla
          </button>
        </div>
      </div>
    </div>
  );
}
