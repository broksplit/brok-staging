import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MoreVertical, ChevronRight, Zap } from 'lucide-react';
import ProjectActionsMenu from './ProjectActionsMenu';
import ConfirmModal from './ConfirmModal';
import {
  deleteProject,
  cancelProject,
  duplicateProject,
  createPaymentLink,
} from '../services/api';
import type { Project } from '../types';

const statusLabels: Record<string, string> = {
  draft: 'Bozza',
  active: 'Attivo',
  paid: 'Pagato',
  cancelled: 'Annullato',
  failed: 'Fallito',
};

const statusColors: Record<string, string> = {
  draft: 'glass-chip-muted',
  active: 'bg-amber-500/20 text-amber-400 border border-amber-500/25',
  paid: 'bg-brok/30 text-brok-mid border border-brok/35',
  cancelled: 'glass-chip-muted',
  failed: 'bg-red-500/20 text-red-400 border border-red-500/25',
};

function relativeDate(iso: string): string {
  const d = new Date(iso);
  const now = Date.now();
  const days = Math.floor((now - d.getTime()) / 86_400_000);
  if (days === 0) return 'Oggi';
  if (days === 1) return 'Ieri';
  if (days < 7) return `${days}g fa`;
  if (days < 30) return `${Math.floor(days / 7)}sett fa`;
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}

interface ProjectSplitCardProps {
  project: Project;
  compact?: boolean;
  onProjectChange?: () => void;
  onError?: (msg: string) => void;
  onSuccess?: (msg: string) => void;
}

export default function ProjectSplitCard({
  project,
  compact = false,
  onProjectChange,
  onError,
  onSuccess,
}: ProjectSplitCardProps) {
  const navigate = useNavigate();
  const menuAnchorRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [loading, setLoading] = useState(false);

  const refresh = () => { onProjectChange?.(); };

  const detailPath = project.is_express ? `/express/${project.id}` : `/projects/${project.id}`;

  const handleEdit = () => { navigate(`/projects/${project.id}/edit`); };
  const handleManageTeam = () => { navigate(detailPath); };

  const handleGenerateLink = async () => {
    setLoading(true);
    try {
      const { payment_link } = await createPaymentLink(project.id);
      if (payment_link) { refresh(); onSuccess?.('Link generato! Invia il link al cliente per il pagamento.'); }
    } catch (err) { onError?.(err instanceof Error ? err.message : 'Errore generazione link'); }
    finally { setLoading(false); }
  };

  const handleDuplicate = async () => {
    setLoading(true);
    try {
      const newProject = await duplicateProject(project.id);
      refresh();
      onSuccess?.('Progetto duplicato! Puoi modificarlo prima di inviarlo al cliente.');
      navigate(`/projects/${newProject.id}/edit`);
    } catch (err) { onError?.(err instanceof Error ? err.message : 'Errore duplicazione'); }
    finally { setLoading(false); }
  };

  const handleDelete = async () => {
    setLoading(true);
    try {
      await deleteProject(project.id);
      setConfirmDelete(false);
      refresh();
      onSuccess?.('Progetto eliminato');
    } catch (err) { onError?.(err instanceof Error ? err.message : 'Errore eliminazione'); }
    finally { setLoading(false); }
  };

  const handleCancel = async () => {
    setLoading(true);
    try {
      await cancelProject(project.id);
      setConfirmCancel(false);
      refresh();
      onSuccess?.('Progetto annullato');
    } catch (err) { onError?.(err instanceof Error ? err.message : 'Errore annullamento'); }
    finally { setLoading(false); }
  };

  const handleCopyLink = async () => {
    const link = project.payment_link;
    if (!link) return;
    try { await navigator.clipboard.writeText(link); onSuccess?.('Link copiato negli appunti'); }
    catch { onError?.('Impossibile copiare il link'); }
  };

  const handleSendToClient = () => {
    const email = project.client_email;
    const subject = encodeURIComponent(`Pagamento progetto: ${project.title}`);
    const body = encodeURIComponent(
      `Ciao,\n\nTi invio il link per il pagamento del progetto "${project.title}":\n\n${project.payment_link}\n\nGrazie!`
    );
    window.open(`mailto:${email || ''}?subject=${subject}&body=${body}`, '_blank');
  };

  const handleViewLink = () => { if (project.payment_link) window.open(project.payment_link, '_blank'); };

  const handleDownloadSummary = () => {
    onSuccess?.('Funzione in arrivo: scarica riepilogo PDF');
  };

  const teamPctUsed = project.team_members.reduce((s, m) => s + m.percentage, 0);

  /* ── Compact row variant (mobile list) ── */
  if (compact) {
    return (
      <Link
        to={detailPath}
        className="glass-card glass-card-interactive flex items-center gap-3 p-3.5"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {project.is_express && <Zap className="w-3.5 h-3.5 text-brok-mid shrink-0" />}
            <h3 className="text-sm font-semibold text-brok-inverse truncate">{project.title}</h3>
            <span className={`shrink-0 inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium ${statusColors[project.status] || 'glass-chip-muted'}`}>
              {statusLabels[project.status] || project.status}
            </span>
          </div>
          <div className="flex items-center gap-2 mt-1 text-xs text-brok-muted">
            <span className="font-medium text-brok-inverse/80">€{project.total_amount.toLocaleString('it-IT')}</span>
            <span>&middot;</span>
            <span>{project.team_members.length} {project.team_members.length === 1 ? 'membro' : 'membri'}</span>
            <span>&middot;</span>
            <span>{relativeDate(project.created_at)}</span>
          </div>
          {teamPctUsed > 0 && teamPctUsed < 100 && (
            <div className="mt-2 h-1 rounded-full bg-white/[0.06] overflow-hidden">
              <div className="h-full rounded-full bg-brok-mid/60" style={{ width: `${Math.min(teamPctUsed, 100)}%` }} />
            </div>
          )}
        </div>
        <ChevronRight className="w-4 h-4 text-brok-muted/60 shrink-0" />
      </Link>
    );
  }

  /* ── Full card variant (grid) ── */
  return (
    <div className="group relative glass-card glass-card-interactive overflow-hidden">
      <Link to={detailPath} className="block p-5 pr-12">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            {project.is_express && <Zap className="w-3.5 h-3.5 text-brok-mid shrink-0" />}
            <h3 className="font-semibold text-brok-inverse line-clamp-1">{project.title}</h3>
          </div>
          <p className="text-sm text-brok-muted">
            €{project.total_amount.toLocaleString('it-IT')} &middot; {project.team_members.length} membri
          </p>
          <div className="flex items-center gap-2">
            <span className={`inline-flex w-fit px-2.5 py-1 rounded-full text-xs font-medium ${statusColors[project.status] || 'glass-chip-muted'}`}>
              {statusLabels[project.status] || project.status}
            </span>
            <span className="text-[11px] text-brok-muted">{relativeDate(project.created_at)}</span>
          </div>
          {teamPctUsed > 0 && teamPctUsed < 100 && (
            <div className="mt-1 h-1 rounded-full bg-white/[0.06] overflow-hidden">
              <div className="h-full rounded-full bg-brok-mid/60" style={{ width: `${Math.min(teamPctUsed, 100)}%` }} />
            </div>
          )}
        </div>
      </Link>

      <div className="absolute top-3 right-3">
        <button
          ref={menuAnchorRef}
          type="button"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setMenuOpen((v) => !v); }}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-brok-muted hover:bg-white/10 hover:text-brok-inverse transition"
          aria-label="Azioni"
        >
          <MoreVertical className="w-5 h-5" />
        </button>
        <ProjectActionsMenu
          project={project}
          isOpen={menuOpen}
          onClose={() => setMenuOpen(false)}
          anchorRef={menuAnchorRef}
          onEdit={handleEdit}
          onManageTeam={handleManageTeam}
          onGenerateLink={handleGenerateLink}
          onDuplicate={handleDuplicate}
          onDelete={() => setConfirmDelete(true)}
          onCopyLink={handleCopyLink}
          onSendToClient={handleSendToClient}
          onViewLink={handleViewLink}
          onCancel={() => setConfirmCancel(true)}
          onDownloadSummary={handleDownloadSummary}
          onViewDetail={() => navigate(detailPath)}
        />
      </div>

      <ConfirmModal
        open={confirmDelete}
        title="Elimina progetto"
        message={<>Sei sicuro di voler eliminare <strong>"{project.title}"</strong>?<br /><span className="text-red-400/90">Questa azione è irreversibile.</span></>}
        confirmLabel="Elimina"
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
        loading={loading}
      />

      <ConfirmModal
        open={confirmCancel}
        title="Annulla progetto"
        message={<>Il link di pagamento verrà disattivato.<br />Vuoi procedere?</>}
        confirmLabel="Annulla progetto"
        cancelLabel="Indietro"
        variant="warning"
        onConfirm={handleCancel}
        onCancel={() => setConfirmCancel(false)}
        loading={loading}
      />
    </div>
  );
}
