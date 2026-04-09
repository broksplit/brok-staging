import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import {
  listNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
} from '../services/api';
import type { Notification } from '../types';

function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Adesso';
  if (diffMins < 60) return `${diffMins} min fa`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h fa`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}g fa`;
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}

export default function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const load = () => {
    listNotifications(false)
      .then(setNotifications)
      .catch(() => setNotifications([]));
    getUnreadCount()
      .then((r) => setUnreadCount(r.count))
      .catch(() => setUnreadCount(0));
  };

  useEffect(() => {
    load();
    const interval = setInterval(load, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!open) return;
    load();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleNotificationClick = (n: Notification) => {
    if (!n.read_at) {
      markNotificationRead(n.id).then(load);
    }
    if (n.link) {
      navigate(n.link);
    }
    setOpen(false);
  };

  const handleMarkAllRead = () => {
    setLoading(true);
    markAllNotificationsRead()
      .then(load)
      .finally(() => setLoading(false));
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative w-9 h-9 rounded-xl flex items-center justify-center text-brok-muted hover:bg-white/[0.08] hover:text-brok-inverse transition border border-transparent hover:border-white/[0.08]"
        aria-label={unreadCount > 0 ? `${unreadCount} notifiche non lette` : 'Notifiche'}
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-xs font-bold flex items-center justify-center">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute top-full right-0 mt-2 w-[min(100vw-2rem,320px)] max-h-[400px] brok-popover overflow-hidden z-50 flex flex-col"
          role="dialog"
          aria-label="Notifiche"
        >
          <div className="p-3 border-b border-white/[0.08] flex items-center justify-between">
            <h3 className="font-semibold text-brok-inverse text-sm">Notifiche</h3>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={loading}
                className="text-xs text-brok hover:underline disabled:opacity-50"
              >
                Segna tutte lette
              </button>
            )}
          </div>
          <div className="overflow-y-auto flex-1 max-h-[340px]">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-brok-muted text-sm">
                Nessuna notifica
              </div>
            ) : (
              <ul className="divide-y divide-white/5">
                {notifications.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => handleNotificationClick(n)}
                      className={`w-full text-left p-3 hover:bg-white/[0.06] transition ${!n.read_at ? 'bg-brok/15' : ''}`}
                    >
                      <div className="flex gap-2">
                        <span
                          className={`shrink-0 w-2 h-2 mt-1.5 rounded-full ${n.read_at ? 'invisible' : 'bg-brok'}`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-brok-inverse text-sm line-clamp-2">
                            {n.title}
                          </p>
                          {n.body && (
                            <p className="text-xs text-brok-muted mt-0.5 line-clamp-2">{n.body}</p>
                          )}
                          <p className="text-xs text-brok-muted mt-1">{formatTime(n.created_at)}</p>
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
