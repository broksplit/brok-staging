import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Search,
  User,
  LogOut,
  MessageCircle,
  Mail,
  Zap,
  Menu,
  X,
} from 'lucide-react';
import Logo from './Logo';
import NotificationBell from './NotificationBell';
import {
  getMe,
  getStripeOnboardingLink,
  getPendingInvitationsCount,
  listChatConversations,
  logout,
} from '../services/api';
import type { User as UserType } from '../types';

const NAV_ITEMS = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/express/new', icon: Zap, label: 'Split Veloce' },
  { to: '/search', icon: Search, label: 'Cerca professionisti' },
  { to: '/invitations', icon: Mail, label: 'Inviti' },
  { to: '/chat', icon: MessageCircle, label: 'Chat' },
  { to: '/profile', icon: User, label: 'Il mio profilo' },
];

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState<UserType | null>(null);
  const [inviteCount, setInviteCount] = useState(0);
  const [chatUnread, setChatUnread] = useState(0);
  const [stripeLoading, setStripeLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.style.overflow = drawerOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [drawerOpen]);

  useEffect(() => {
    getMe().then(setUser).catch(() => setUser(null));
  }, []);

  useEffect(() => {
    getPendingInvitationsCount().then(setInviteCount).catch(() => setInviteCount(0));
  }, []);

  useEffect(() => {
    listChatConversations()
      .then((convs) => setChatUnread(convs.reduce((s, c) => s + c.unread_count, 0)))
      .catch(() => setChatUnread(0));
    const iv = setInterval(() => {
      listChatConversations()
        .then((convs) => setChatUnread(convs.reduce((s, c) => s + c.unread_count, 0)))
        .catch(() => {});
    }, 30_000);
    return () => clearInterval(iv);
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const isStripeActive = user?.stripe_account_status === 'active';

  const handleConnectStripe = async () => {
    setStripeLoading(true);
    try {
      const { url } = await getStripeOnboardingLink();
      if (url) window.location.href = url;
    } catch {
      setStripeLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* ── Top header ── */}
      <header className="sticky top-0 z-40 brok-chrome border-b border-white/[0.08]">
        <div className="flex items-center justify-between px-4 h-14">
          <Logo height={30} dark />
          <div className="flex items-center gap-1">
            <NotificationBell />
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-brok-muted hover:bg-white/[0.08] hover:text-brok-inverse transition border border-transparent hover:border-white/[0.08]"
              aria-label="Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
        {user && !isStripeActive && (
          <button
            type="button"
            onClick={handleConnectStripe}
            disabled={stripeLoading}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-amber-500/15 border-t border-amber-500/20 text-amber-300 text-xs font-medium disabled:opacity-50"
          >
            <Zap className="w-3.5 h-3.5" />
            {stripeLoading ? 'Caricamento...' : 'Connetti Stripe per ricevere pagamenti'}
          </button>
        )}
      </header>

      {/* ── Drawer backdrop ── */}
      <div
        className={`fixed inset-0 z-50 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
          drawerOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setDrawerOpen(false)}
        aria-hidden
      />

      {/* ── Drawer (slide from right) ── */}
      <aside
        className={`fixed top-0 right-0 bottom-0 z-50 w-[280px] max-w-[85vw] brok-chrome border-l border-white/[0.08] flex flex-col transition-transform duration-300 ease-out ${
          drawerOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between p-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full glass-avatar-placeholder flex items-center justify-center text-brok-mid font-semibold text-sm shrink-0">
              {user?.full_name?.charAt(0) || '?'}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-brok-inverse truncate">
                {user?.full_name || 'Utente'}
              </p>
              {isStripeActive ? (
                <p className="text-xs text-brok-mid flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-brok-mid shadow-[0_0_8px_rgba(76,175,125,0.6)]" />
                  Stripe attivo
                </p>
              ) : (
                <button
                  type="button"
                  onClick={handleConnectStripe}
                  disabled={stripeLoading}
                  className="text-xs text-amber-400/95 hover:text-amber-300 font-medium disabled:opacity-50"
                >
                  {stripeLoading ? '...' : 'Connetti Stripe'}
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-brok-muted hover:bg-white/[0.08] hover:text-brok-inverse transition"
            aria-label="Chiudi menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/dashboard'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? 'brok-nav-active text-brok-mid'
                    : 'border border-transparent text-brok-muted brok-nav-idle'
                }`
              }
            >
              <Icon className="w-5 h-5 flex-shrink-0 opacity-90" />
              <span className="flex-1">{label}</span>
              {to === '/invitations' && inviteCount > 0 && (
                <span className="min-w-[1.25rem] h-5 px-1 flex items-center justify-center rounded-full bg-red-500/90 text-white text-xs font-semibold shadow-sm shadow-red-900/40">
                  {inviteCount > 99 ? '99+' : inviteCount}
                </span>
              )}
              {to === '/chat' && chatUnread > 0 && (
                <span className="min-w-[1.25rem] h-5 px-1 flex items-center justify-center rounded-full bg-brok text-white text-xs font-semibold">
                  {chatUnread > 99 ? '99+' : chatUnread}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-brok-muted brok-nav-idle"
          >
            <LogOut className="w-5 h-5 flex-shrink-0" />
            Esci
          </button>
        </div>
      </aside>

      {/* ── Content ── */}
      <main className="flex-1 relative">
        <Outlet />
      </main>

      {/* ── Mobile bottom tab bar ── */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 brok-chrome border-t border-white/[0.1] safe-area-pb z-30">
        <div className="grid grid-cols-4 py-1.5">
          <NavLink
            to="/dashboard"
            end
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 py-1.5 rounded-xl transition-all ${
                isActive ? 'text-brok-mid brok-nav-active mx-1' : 'text-brok-muted brok-nav-idle mx-1'
              }`
            }
          >
            <LayoutDashboard className="w-[22px] h-[22px]" />
            <span className="text-[11px] font-medium">Home</span>
          </NavLink>
          <NavLink
            to="/search"
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 py-1.5 rounded-xl transition-all ${
                isActive ? 'text-brok-mid brok-nav-active mx-1' : 'text-brok-muted brok-nav-idle mx-1'
              }`
            }
          >
            <Search className="w-[22px] h-[22px]" />
            <span className="text-[11px] font-medium">Cerca</span>
          </NavLink>
          <NavLink
            to="/chat"
            className={({ isActive }) =>
              `relative flex flex-col items-center gap-0.5 py-1.5 rounded-xl transition-all ${
                isActive ? 'text-brok-mid brok-nav-active mx-1' : 'text-brok-muted brok-nav-idle mx-1'
              }`
            }
          >
            <div className="relative">
              <MessageCircle className="w-[22px] h-[22px]" />
              {chatUnread > 0 && (
                <span className="absolute -top-1 -right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-brok text-white text-[9px] font-bold flex items-center justify-center">
                  {chatUnread > 9 ? '9+' : chatUnread}
                </span>
              )}
            </div>
            <span className="text-[11px] font-medium">Chat</span>
          </NavLink>
          <NavLink
            to="/profile"
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 py-1.5 rounded-xl transition-all ${
                isActive ? 'text-brok-mid brok-nav-active mx-1' : 'text-brok-muted brok-nav-idle mx-1'
              }`
            }
          >
            <User className="w-[22px] h-[22px]" />
            <span className="text-[11px] font-medium">Profilo</span>
          </NavLink>
        </div>
      </nav>

      <div className="lg:hidden h-[4.25rem]" aria-hidden />
    </div>
  );
}
