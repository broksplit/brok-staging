import { getAssetUrl } from '../../services/api';
import { eventDotClass } from './eventColors';
import type { TimelineEntry } from '../../types';

type E = Extract<TimelineEntry, { entry_type: 'event' }>;

function formatWhen(iso: string) {
  try {
    return new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(iso)
    );
  } catch {
    return iso;
  }
}

export default function TimelineEventEntry({ ev }: { ev: E }) {
  const dot = eventDotClass(ev.event_type);
  const avatar = ev.actor ? getAssetUrl(ev.actor.avatar_url) : null;

  return (
    <div className="relative flex gap-4 pl-1">
      <div className="flex flex-col items-center pt-1">
        <span className={`timeline-dot rounded-full ${dot}`} style={{ width: 8, height: 8 }} />
      </div>
      <div className="flex-1 min-w-0 pb-6">
        <p className="text-xs text-brok-muted mb-1">{formatWhen(ev.created_at)}</p>
        <p className="text-brok-inverse font-medium leading-snug">{ev.title}</p>
        {ev.description && (
          <p className="text-sm text-brok-muted mt-1 whitespace-pre-wrap">{ev.description}</p>
        )}
        {ev.actor && (
          <div className="flex items-center gap-2 mt-2">
            {avatar ? (
              <img src={avatar} alt="" className="w-6 h-6 rounded-full object-cover border border-white/10" />
            ) : (
              <div className="w-6 h-6 rounded-full bg-brok/30 flex items-center justify-center text-[10px] text-brok font-semibold">
                {ev.actor.full_name.charAt(0).toUpperCase()}
              </div>
            )}
            <span className="text-xs text-brok-muted">{ev.actor.full_name}</span>
          </div>
        )}
      </div>
    </div>
  );
}
