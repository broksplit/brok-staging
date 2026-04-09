import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, X } from 'lucide-react';
import { acceptInvitation, declineInvitation } from '../../services/api';
import type { ReceivedInvitationItem } from '../../types';

interface Props {
  invitations: ReceivedInvitationItem[];
  onAction: () => void;
}

export default function PendingInvitesSection({ invitations, onAction }: Props) {
  const pending = invitations.filter((i) => i.status === 'pending' || i.status === 'countered');
  const [acting, setActing] = useState<string | null>(null);

  if (pending.length === 0) return null;

  const handleAccept = async (id: string) => {
    setActing(id);
    try {
      await acceptInvitation(id);
      onAction();
    } catch { /* handled upstream */ }
    finally { setActing(null); }
  };

  const handleDecline = async (id: string) => {
    setActing(id);
    try {
      await declineInvitation(id);
      onAction();
    } catch { /* handled upstream */ }
    finally { setActing(null); }
  };

  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-brok-inverse">
          Inviti in attesa
          <span className="ml-2 inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1 rounded-full bg-amber-500/25 text-amber-300 text-xs font-bold">
            {pending.length}
          </span>
        </h2>
        <Link to="/invitations" className="text-xs text-brok-mid font-medium flex items-center gap-0.5 hover:underline">
          Vedi tutti <ArrowRight className="w-3 h-3" />
        </Link>
      </div>
      <div className="space-y-2.5">
        {pending.slice(0, 3).map((inv) => (
          <div
            key={inv.id}
            className="glass-card p-3.5 flex items-center gap-3"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-brok-inverse truncate">{inv.project.title}</p>
              <p className="text-xs text-brok-muted mt-0.5">
                {inv.proposed_percentage}% &middot; €{Number(inv.net_amount ?? 0).toLocaleString('it-IT', { minimumFractionDigits: 2 })} netto
                {inv.role && <span className="ml-1.5 text-brok-muted/75">&middot; {inv.role}</span>}
              </p>
            </div>
            {inv.status === 'pending' && (
              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={acting === inv.id}
                  onClick={() => handleAccept(inv.id)}
                  className="w-8 h-8 rounded-xl flex items-center justify-center bg-brok/25 text-brok-mid hover:bg-brok/40 transition disabled:opacity-50"
                  aria-label="Accetta"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={acting === inv.id}
                  onClick={() => handleDecline(inv.id)}
                  className="w-8 h-8 rounded-xl flex items-center justify-center bg-white/[0.05] text-brok-muted hover:bg-red-500/20 hover:text-red-400 transition disabled:opacity-50"
                  aria-label="Rifiuta"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            {inv.status === 'countered' && (
              <span className="text-[11px] text-amber-400 font-medium shrink-0">Controproposta</span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
