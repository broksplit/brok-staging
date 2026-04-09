import { TrendingUp, Clock, CheckCircle2, FileEdit } from 'lucide-react';
import type { Project } from '../../types';

interface Props {
  projects: Project[];
  loading: boolean;
}

export default function DashboardHeroKPI({ projects, loading }: Props) {
  const volume = projects.reduce((s, p) => s + Number(p.total_amount), 0);
  const paid = projects.filter((p) => p.status === 'paid');
  const active = projects.filter((p) => p.status === 'active');
  const drafts = projects.filter((p) => p.status === 'draft');

  const paidVolume = paid.reduce((s, p) => s + Number(p.total_amount), 0);

  if (loading) {
    return (
      <div className="glass-card p-5 space-y-4 animate-pulse">
        <div className="h-3 w-28 rounded bg-white/[0.06]" />
        <div className="h-9 w-44 rounded bg-white/[0.08]" />
        <div className="flex gap-3">
          <div className="h-14 flex-1 rounded-xl bg-white/[0.04]" />
          <div className="h-14 flex-1 rounded-xl bg-white/[0.04]" />
          <div className="h-14 flex-1 rounded-xl bg-white/[0.04]" />
        </div>
      </div>
    );
  }

  return (
    <div className="glass-card p-5">
      <p className="text-xs font-medium text-brok-muted uppercase tracking-wider mb-1">Volume totale</p>
      <p className="text-3xl sm:text-4xl font-bold text-brok-inverse tracking-tight">
        €{volume.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
      </p>
      {paidVolume > 0 && (
        <p className="text-xs text-brok-mid mt-1 flex items-center gap-1">
          <TrendingUp className="w-3 h-3" />
          €{paidVolume.toLocaleString('it-IT', { minimumFractionDigits: 2 })} incassati
        </p>
      )}

      <div className="grid grid-cols-3 gap-2.5 mt-5">
        <div className="rounded-xl bg-white/[0.04] border border-white/[0.06] px-3 py-2.5 text-center">
          <div className="flex items-center justify-center gap-1.5 mb-1">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-[11px] font-medium text-brok-muted">Attivi</span>
          </div>
          <p className="text-lg font-bold text-brok-inverse">{active.length}</p>
        </div>
        <div className="rounded-xl bg-white/[0.04] border border-white/[0.06] px-3 py-2.5 text-center">
          <div className="flex items-center justify-center gap-1.5 mb-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-brok-mid" />
            <span className="text-[11px] font-medium text-brok-muted">Pagati</span>
          </div>
          <p className="text-lg font-bold text-brok-inverse">{paid.length}</p>
        </div>
        <div className="rounded-xl bg-white/[0.04] border border-white/[0.06] px-3 py-2.5 text-center">
          <div className="flex items-center justify-center gap-1.5 mb-1">
            <FileEdit className="w-3.5 h-3.5 text-brok-muted" />
            <span className="text-[11px] font-medium text-brok-muted">Bozze</span>
          </div>
          <p className="text-lg font-bold text-brok-inverse">{drafts.length}</p>
        </div>
      </div>
    </div>
  );
}
