import { Check, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { getAssetUrl } from '../../services/api';
import type { TimelineEntry } from '../../types';

type M = Extract<TimelineEntry, { entry_type: 'milestone' }>;

function formatDate(iso: string | null) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium' }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function TimelineMilestoneEntry({
  ms,
  canEdit,
  onEdit,
  onComplete,
  onReopen,
  onDelete,
  busy,
}: {
  ms: M;
  canEdit: boolean;
  onEdit: () => void;
  onComplete: () => void;
  onReopen: () => void;
  onDelete: () => void;
  busy: boolean;
}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let overdue = false;
  if (ms.due_date && !ms.is_completed) {
    const d = new Date(ms.due_date + 'T12:00:00');
    d.setHours(0, 0, 0, 0);
    overdue = d < today;
  }

  const cardClass = [
    'milestone-card rounded-lg p-4 border border-white/10 bg-white/[0.04]',
    'border-l-[3px]',
    ms.is_completed ? 'border-l-white/30 opacity-80' : overdue ? 'border-l-[#f87171]' : 'border-l-[#4CAF7D]',
  ].join(' ');

  const creatorAvatar = ms.created_by ? getAssetUrl(ms.created_by.avatar_url) : null;

  return (
    <div className="relative flex gap-4 pl-1">
      <div className="flex flex-col items-center pt-1">
        <span
          className={`timeline-dot-milestone rounded-full border-2 border-[#4CAF7D] ${
            ms.is_completed ? 'bg-[#4CAF7D]' : 'bg-transparent'
          }`}
          style={{ width: 14, height: 14 }}
        />
      </div>
      <div className={`flex-1 min-w-0 pb-6 ${cardClass}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#4CAF7D] font-semibold">Milestone</span>
            <h3
              className={`font-semibold text-brok-inverse mt-0.5 ${
                ms.is_completed ? 'line-through text-brok-muted' : ''
              }`}
            >
              {ms.title}
            </h3>
          </div>
          {canEdit && (
            <div className="flex gap-1 shrink-0">
              {!ms.is_completed && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onComplete}
                  className="p-1.5 rounded-lg text-emerald-400 hover:bg-white/5 disabled:opacity-40"
                  title="Completa"
                >
                  <Check className="w-4 h-4" />
                </button>
              )}
              {ms.is_completed && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onReopen}
                  className="p-1.5 rounded-lg text-brok-muted hover:bg-white/5 disabled:opacity-40"
                  title="Riapri"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={onEdit}
                className="p-1.5 rounded-lg text-brok-muted hover:text-brok-inverse disabled:opacity-40"
                title="Modifica"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onDelete}
                className="p-1.5 rounded-lg text-red-400/80 hover:bg-red-500/10 disabled:opacity-40"
                title="Elimina"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
        {ms.description && (
          <p className="text-sm text-brok-muted mt-2 whitespace-pre-wrap">{ms.description}</p>
        )}
        <div className="flex flex-wrap gap-2 mt-3 text-xs">
          {ms.due_date && (
            <span className="text-brok-muted">
              📅 entro {formatDate(ms.due_date)}
              {overdue && !ms.is_completed && <span className="text-amber-400 ml-1">· Scaduta</span>}
            </span>
          )}
          <span
            className={
              ms.is_completed ? 'text-emerald-400/90' : overdue ? 'text-amber-400' : 'text-brok-muted'
            }
          >
            {ms.is_completed ? '✅ Completata' : '⏳ In attesa'}
          </span>
        </div>
        {ms.created_by && (
          <div className="flex items-center gap-2 mt-2">
            {creatorAvatar ? (
              <img src={creatorAvatar} alt="" className="w-5 h-5 rounded-full object-cover border border-white/10" />
            ) : (
              <div className="w-5 h-5 rounded-full bg-brok/30 flex items-center justify-center text-[9px] text-brok">
                {ms.created_by.full_name.charAt(0)}
              </div>
            )}
            <span className="text-xs text-brok-muted">da {ms.created_by.full_name}</span>
          </div>
        )}
        {ms.is_completed && ms.completed_at && ms.completed_by && (
          <p className="text-xs text-brok-muted mt-2">
            Completata da {ms.completed_by.full_name} il {formatDate(ms.completed_at)}
          </p>
        )}
      </div>
    </div>
  );
}
