import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CreditCard,
  UserPlus,
  MessageCircle,
  FolderPlus,
  FileText,
  type LucideIcon,
} from 'lucide-react';
import type { Notification } from '../../types';

const ICON_MAP: Record<string, LucideIcon> = {
  payment: CreditCard,
  invitation: UserPlus,
  chat: MessageCircle,
  project: FolderPlus,
  document: FileText,
};

function iconFor(type: string): LucideIcon {
  for (const [key, icon] of Object.entries(ICON_MAP)) {
    if (type.toLowerCase().includes(key)) return icon;
  }
  return Bell;
}

function relativeTime(iso: string): string {
  const d = new Date(iso);
  const now = Date.now();
  const diffMs = now - d.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Ora';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}g`;
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}

interface Props {
  notifications: Notification[];
}

export default function RecentActivityFeed({ notifications }: Props) {
  const navigate = useNavigate();
  const items = notifications.slice(0, 5);

  if (items.length === 0) return null;

  return (
    <section>
      <h2 className="text-sm font-semibold text-brok-inverse mb-3">Attivit&agrave; recente</h2>
      <div className="glass-card overflow-hidden divide-y divide-white/[0.05]">
        {items.map((n) => {
          const Icon = iconFor(n.type);
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => n.link && navigate(n.link)}
              className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-white/[0.04] transition"
            >
              <div className="w-8 h-8 rounded-xl bg-white/[0.06] flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-brok-muted" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-brok-inverse line-clamp-1">{n.title}</p>
                {n.body && <p className="text-xs text-brok-muted line-clamp-1 mt-0.5">{n.body}</p>}
              </div>
              <span className="text-[11px] text-brok-muted shrink-0 tabular-nums">{relativeTime(n.created_at)}</span>
              {!n.read_at && (
                <span className="w-2 h-2 rounded-full bg-brok-mid shrink-0" />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
