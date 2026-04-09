import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import {
  listProjectTimeline,
  createProjectMilestone,
  patchProjectMilestone,
  completeProjectMilestone,
  reopenProjectMilestone,
  deleteProjectMilestone,
} from '../../services/api';
import type { TimelineEntry } from '../../types';
import TimelineDateSeparator from './TimelineDateSeparator';
import TimelineMilestoneEntry from './TimelineMilestoneEntry';
import AddMilestoneModal from './AddMilestoneModal';

type Props = {
  projectId: string;
  isLead: boolean;
  currentUserId: string | null;
};

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function milestoneSortDate(e: Extract<TimelineEntry, { entry_type: 'milestone' }>): Date {
  if (e.due_date) return new Date(e.due_date + 'T12:00:00');
  return new Date(e.created_at);
}

function separatorLabel(d: Date): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const y = new Date(today);
  y.setDate(y.getDate() - 1);
  const dd = new Date(d);
  dd.setHours(0, 0, 0, 0);
  if (sameDay(dd, today)) return 'Oggi';
  if (sameDay(dd, y)) return 'Ieri';
  return d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

type MilestoneItem = Extract<TimelineEntry, { entry_type: 'milestone' }>;

export default function ProjectTimeline({ projectId, isLead, currentUserId }: Props) {
  const [items, setItems] = useState<TimelineEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editMs, setEditMs] = useState<MilestoneItem | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setErr('');
    listProjectTimeline(projectId, 'milestones')
      .then(setItems)
      .catch((e) => setErr(e instanceof Error ? e.message : 'Errore'))
      .finally(() => setLoading(false));
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const milestones = useMemo(
    () => items.filter((e): e is MilestoneItem => e.entry_type === 'milestone'),
    [items],
  );

  const rows = useMemo(() => {
    const out: ({ kind: 'sep'; label: string } | { kind: 'ms'; ms: MilestoneItem })[] = [];
    let lastDay: string | null = null;
    for (const ms of milestones) {
      const d = milestoneSortDate(ms);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (key !== lastDay) {
        lastDay = key;
        out.push({ kind: 'sep', label: separatorLabel(d) });
      }
      out.push({ kind: 'ms', ms });
    }
    return out;
  }, [milestones]);

  const canManageMilestone = (ms: MilestoneItem) =>
    isLead || (currentUserId != null && ms.created_by?.id === currentUserId);

  const handleMilestoneSubmit = async (data: { title: string; description?: string; due_date?: string | null }) => {
    if (editMs) {
      await patchProjectMilestone(projectId, editMs.id, data);
    } else {
      await createProjectMilestone(projectId, data);
    }
    load();
  };

  const completedCount = milestones.filter((m) => m.is_completed).length;

  return (
    <div className="space-y-2">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-brok-inverse flex items-center gap-2">
            Timeline
          </h2>
          <p className="text-sm text-brok-muted mt-1">
            Fasi e traguardi del progetto.
            {milestones.length > 0 && (
              <span className="ml-2 text-brok-mid">
                {completedCount}/{milestones.length} completate
              </span>
            )}
          </p>
        </div>
        {isLead && (
          <button
            type="button"
            onClick={() => {
              setEditMs(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brok text-white font-medium hover:bg-brok-hover w-fit"
          >
            <Plus className="w-4 h-4" />
            Aggiungi milestone
          </button>
        )}
      </div>

      {milestones.length > 0 && (
        <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden mb-2">
          <div
            className="h-full rounded-full bg-brok-mid/70 transition-all duration-500"
            style={{ width: `${(completedCount / milestones.length) * 100}%` }}
          />
        </div>
      )}

      {err && (
        <div className="p-3 rounded-lg bg-red-500/15 text-red-400 text-sm border border-red-500/30">{err}</div>
      )}

      {loading && (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-brok border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {!loading && milestones.length === 0 && (
        <p className="text-brok-muted text-center py-12">
          Nessuna milestone. {isLead ? 'Aggiungi la prima per tracciare il progresso.' : ''}
        </p>
      )}

      {!loading && milestones.length > 0 && (
        <div className="relative pl-2">
          <div
            className="absolute left-[11px] top-0 bottom-0 w-0.5 rounded-full"
            style={{
              background: 'linear-gradient(to bottom, #2E7D52, #1B5E37, transparent)',
            }}
          />
          <div className="space-y-0 relative">
            {rows.map((row, i) => {
              if (row.kind === 'sep') {
                return <TimelineDateSeparator key={`sep-${i}-${row.label}`} label={row.label} />;
              }
              const ms = row.ms;
              const can = canManageMilestone(ms);
              return (
                <TimelineMilestoneEntry
                  key={ms.id}
                  ms={ms}
                  canEdit={can}
                  busy={busyId === ms.id}
                  onEdit={() => {
                    setEditMs(ms);
                    setModalOpen(true);
                  }}
                  onComplete={async () => {
                    setBusyId(ms.id);
                    try {
                      await completeProjectMilestone(projectId, ms.id);
                      load();
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  onReopen={async () => {
                    setBusyId(ms.id);
                    try {
                      await reopenProjectMilestone(projectId, ms.id);
                      load();
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  onDelete={async () => {
                    if (!window.confirm('Eliminare questa milestone?')) return;
                    setBusyId(ms.id);
                    try {
                      await deleteProjectMilestone(projectId, ms.id);
                      load();
                    } finally {
                      setBusyId(null);
                    }
                  }}
                />
              );
            })}
          </div>
        </div>
      )}

      <AddMilestoneModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditMs(null);
        }}
        initial={editMs}
        onSubmit={handleMilestoneSubmit}
      />
    </div>
  );
}
