import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Zap, FolderOpen } from 'lucide-react';
import {
  getMe,
  listProjects,
  listReceivedInvitations,
  listNotifications,
  listChatConversations,
} from '../services/api';
import type { ChatConversation } from '../services/api';
import type { Project, ReceivedInvitationItem, Notification } from '../types';

import DashboardHeroKPI from '../components/dashboard/DashboardHeroKPI';
import QuickActionsRow from '../components/dashboard/QuickActionsRow';
import PendingInvitesSection from '../components/dashboard/PendingInvitesSection';
import RecentActivityFeed from '../components/dashboard/RecentActivityFeed';
import UnreadChatsPreview from '../components/dashboard/UnreadChatsPreview';
import ProjectSplitCard from '../components/ProjectSplitCard';

const STATUS_ORDER: Record<string, number> = {
  active: 0,
  draft: 1,
  paid: 2,
  failed: 3,
  cancelled: 4,
};

function sortProjects(projects: Project[]): Project[] {
  return [...projects].sort((a, b) => {
    const oa = STATUS_ORDER[a.status] ?? 5;
    const ob = STATUS_ORDER[b.status] ?? 5;
    if (oa !== ob) return oa - ob;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

export default function Dashboard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [invitations, setInvitations] = useState<ReceivedInvitationItem[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [chats, setChats] = useState<ChatConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [, proj, inv, notif, convs] = await Promise.all([
        getMe().catch(() => null),
        listProjects().catch(() => [] as Project[]),
        listReceivedInvitations().catch(() => [] as ReceivedInvitationItem[]),
        listNotifications().catch(() => [] as Notification[]),
        listChatConversations().catch(() => [] as ChatConversation[]),
      ]);
      setProjects(proj);
      setInvitations(inv);
      setNotifications(notif);
      setChats(convs);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 4000);
    return () => clearTimeout(t);
  }, [flash]);

  const sorted = sortProjects(projects);

  return (
    <div className="min-h-screen">
      <div className="max-w-2xl lg:max-w-5xl mx-auto px-4 py-4 lg:py-8 space-y-5">
        {/* Flash message */}
        {flash && (
          <div
            className={`glass-card p-3.5 text-sm font-medium backdrop-blur-xl ${
              flash.type === 'success'
                ? 'border-brok/40 bg-brok/15 text-brok-mid'
                : 'border-red-500/35 bg-red-500/15 text-red-300'
            }`}
          >
            {flash.message}
          </div>
        )}

        {/* [A] Hero KPI */}
        <DashboardHeroKPI projects={projects} loading={loading} />

        {/* [B] Mode selector cards */}
        <div className="grid grid-cols-2 gap-3">
          <Link
            to="/express/new"
            className="glass-card glass-card-interactive p-4 flex flex-col items-center text-center gap-2 group"
          >
            <div className="w-11 h-11 rounded-xl bg-brok/20 flex items-center justify-center group-hover:bg-brok/30 transition">
              <Zap className="w-5 h-5 text-brok-mid" />
            </div>
            <div>
              <p className="text-sm font-semibold text-brok-inverse">Split Veloce</p>
              <p className="text-[11px] text-brok-muted mt-0.5 leading-tight">
                Dividi un pagamento in pochi secondi
              </p>
            </div>
          </Link>
          <Link
            to="/projects/new"
            className="glass-card glass-card-interactive p-4 flex flex-col items-center text-center gap-2 group"
          >
            <div className="w-11 h-11 rounded-xl bg-white/[0.06] flex items-center justify-center group-hover:bg-white/10 transition">
              <FolderOpen className="w-5 h-5 text-brok-muted" />
            </div>
            <div>
              <p className="text-sm font-semibold text-brok-inverse">Nuovo Progetto</p>
              <p className="text-[11px] text-brok-muted mt-0.5 leading-tight">
                Team, documenti, timeline e altro
              </p>
            </div>
          </Link>
        </div>

        {/* [B2] Quick actions */}
        <QuickActionsRow />

        {/* [C] Pending invites */}
        <PendingInvitesSection invitations={invitations} onAction={loadAll} />

        {/* [D] Recent activity */}
        <RecentActivityFeed notifications={notifications} />

        {/* [E] Projects */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-brok-inverse">I tuoi progetti e split</h2>
            <Link
              to="/projects/new"
              className="text-xs text-brok-mid font-medium flex items-center gap-0.5 hover:underline"
            >
              <Plus className="w-3 h-3" /> Nuovo
            </Link>
          </div>

          {loading ? (
            <div className="space-y-2.5 animate-pulse">
              {[1, 2, 3].map((i) => (
                <div key={i} className="glass-card h-[72px] rounded-2xl" />
              ))}
            </div>
          ) : sorted.length === 0 ? (
            <div className="glass-card p-8 text-center">
              <p className="text-brok-muted mb-4">Nessun progetto ancora. Comincia subito!</p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link
                  to="/express/new"
                  className="glass-btn-primary inline-flex gap-1.5 px-5 py-2.5 text-sm font-semibold rounded-xl"
                >
                  <Zap className="w-4 h-4" />
                  Split Veloce
                </Link>
                <Link
                  to="/projects/new"
                  className="glass-btn inline-flex gap-1.5 px-5 py-2.5 text-sm font-medium rounded-xl"
                >
                  <FolderOpen className="w-4 h-4" />
                  Nuovo progetto
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Mobile: compact list */}
              <div className="lg:hidden space-y-2.5">
                {sorted.map((p) => (
                  <ProjectSplitCard
                    key={p.id}
                    project={p}
                    compact
                    onProjectChange={loadAll}
                    onError={(msg) => setFlash({ type: 'error', message: msg })}
                    onSuccess={(msg) => setFlash({ type: 'success', message: msg })}
                  />
                ))}
              </div>
              {/* Desktop: grid */}
              <div className="hidden lg:grid lg:grid-cols-2 xl:grid-cols-3 gap-4">
                {sorted.map((p) => (
                  <ProjectSplitCard
                    key={p.id}
                    project={p}
                    onProjectChange={loadAll}
                    onError={(msg) => setFlash({ type: 'error', message: msg })}
                    onSuccess={(msg) => setFlash({ type: 'success', message: msg })}
                  />
                ))}
              </div>
            </>
          )}
        </section>

        {/* [F] Unread chats */}
        <UnreadChatsPreview conversations={chats} />
      </div>
    </div>
  );
}
