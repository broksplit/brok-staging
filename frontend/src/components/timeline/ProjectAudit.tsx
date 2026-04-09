import { useCallback, useEffect, useMemo, useState } from 'react';
import { listProjectTimeline } from '../../services/api';
import type { TimelineEntry } from '../../types';
import TimelineDateSeparator from './TimelineDateSeparator';
import TimelineEventEntry from './TimelineEventEntry';

type Props = {
  projectId: string;
};

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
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
  return d.toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function ProjectAudit({ projectId }: Props) {
  const [items, setItems] = useState<TimelineEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    setErr('');
    listProjectTimeline(projectId, 'events')
      .then(setItems)
      .catch((e) => setErr(e instanceof Error ? e.message : 'Errore'))
      .finally(() => setLoading(false));
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => {
    const out: ({ kind: 'sep'; label: string } | { kind: 'entry'; entry: TimelineEntry })[] = [];
    let lastDay: string | null = null;
    for (const entry of items) {
      if (entry.entry_type !== 'event') continue;
      const d = new Date(entry.created_at);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (key !== lastDay) {
        lastDay = key;
        out.push({ kind: 'sep', label: separatorLabel(d) });
      }
      out.push({ kind: 'entry', entry });
    }
    return out;
  }, [items]);

  return (
    <div className="space-y-2">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-brok-inverse flex items-center gap-2">
          Audit
        </h2>
        <p className="text-sm text-brok-muted mt-1">
          Registro automatico di tutte le azioni eseguite sul progetto.
        </p>
      </div>

      {err && (
        <div className="p-3 rounded-lg bg-red-500/15 text-red-400 text-sm border border-red-500/30">
          {err}
        </div>
      )}

      {loading && (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-brok border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {!loading && rows.length === 0 && (
        <p className="text-brok-muted text-center py-12">Nessun evento registrato.</p>
      )}

      {!loading && rows.length > 0 && (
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
              const entry = row.entry;
              if (entry.entry_type === 'event') {
                return <TimelineEventEntry key={entry.id} ev={entry} />;
              }
              return null;
            })}
          </div>
        </div>
      )}
    </div>
  );
}
