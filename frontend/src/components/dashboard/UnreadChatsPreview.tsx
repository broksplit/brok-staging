import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { ChatConversation } from '../../services/api';

interface Props {
  conversations: ChatConversation[];
}

export default function UnreadChatsPreview({ conversations }: Props) {
  const unread = conversations.filter((c) => c.unread_count > 0);

  if (unread.length === 0) return null;

  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-brok-inverse">
          Messaggi non letti
        </h2>
        <Link to="/chat" className="text-xs text-brok-mid font-medium flex items-center gap-0.5 hover:underline">
          Apri chat <ArrowRight className="w-3 h-3" />
        </Link>
      </div>
      <div className="space-y-2">
        {unread.slice(0, 3).map((c) => (
          <Link
            key={c.other_user_id}
            to={`/chat?with=${c.other_user_id}&name=${encodeURIComponent(c.other_user_name)}`}
            className="glass-card glass-card-interactive flex items-center gap-3 p-3.5"
          >
            <div className="w-9 h-9 rounded-full glass-avatar-placeholder flex items-center justify-center text-brok-mid font-semibold text-sm shrink-0">
              {c.other_user_name.charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-brok-inverse truncate">{c.other_user_name}</p>
              {c.last_message && (
                <p className="text-xs text-brok-muted truncate mt-0.5">{c.last_message}</p>
              )}
            </div>
            <span className="min-w-[1.25rem] h-5 px-1 flex items-center justify-center rounded-full bg-brok text-white text-xs font-bold shrink-0">
              {c.unread_count > 9 ? '9+' : c.unread_count}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
