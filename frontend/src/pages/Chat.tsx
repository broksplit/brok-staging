import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MessageCircle, Send, ArrowLeft } from 'lucide-react';
import {
  listChatConversations,
  getChatMessages,
  sendChatMessage,
  getMe,
} from '../services/api';
import type { ChatConversation, ChatMessage } from '../services/api';

export default function Chat() {
  const [searchParams] = useSearchParams();
  const withUserId = searchParams.get('with');
  const withUserName = searchParams.get('name');
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [selectedOther, setSelectedOther] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    getMe()
      .then((u) => setCurrentUserId(u.id))
      .catch(() => {});
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const list = await listChatConversations();
      setConversations(list);
    } catch {
      setConversations([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (withUserId) {
      const conv = conversations.find((c) => c.other_user_id === withUserId);
      if (conv) {
        setSelectedOther({ id: conv.other_user_id, name: conv.other_user_name });
      } else {
        setSelectedOther({ id: withUserId, name: withUserName || 'Utente' });
      }
    }
  }, [withUserId, withUserName, conversations]);

  useEffect(() => {
    if (!selectedOther) {
      setMessages([]);
      return;
    }
    getChatMessages(selectedOther.id)
      .then(setMessages)
      .catch(() => setMessages([]));
  }, [selectedOther?.id]);

  useEffect(() => {
    if (!selectedOther) return;
    pollRef.current = setInterval(() => {
      getChatMessages(selectedOther.id)
        .then(setMessages)
        .catch(() => {});
    }, 5000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [selectedOther?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    const content = newMessage.trim();
    if (!content || !selectedOther || !currentUserId || sending) return;
    setSending(true);
    setError(null);
    try {
      const msg = await sendChatMessage({
        recipient_id: selectedOther.id,
        content,
      });
      setMessages((prev) => [...prev, msg]);
      setNewMessage('');
      loadConversations();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Errore invio');
    } finally {
      setSending(false);
    }
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' });
  };

  return (
    <div className="min-h-screen">
      <div className="max-w-4xl mx-auto px-4 py-6">
        <h1 className="text-2xl font-bold text-brok-inverse mb-6 flex items-center gap-2">
          <MessageCircle className="w-7 h-7 text-brok" />
          Chat
        </h1>

        <div className="glass-card overflow-hidden flex flex-col" style={{ minHeight: '500px' }}>
          <div className="flex flex-1 min-h-0">
            {/* Lista conversazioni */}
            <div className="w-full md:w-80 border-r border-white/10 flex flex-col">
              <div className="p-3 border-b border-white/10">
                <p className="text-xs font-medium text-brok-muted">Conversazioni</p>
              </div>
              <div className="flex-1 overflow-y-auto">
                {loading ? (
                  <p className="p-4 text-sm text-brok-muted">Caricamento...</p>
                ) : conversations.length === 0 && !selectedOther ? (
                  <p className="p-4 text-sm text-brok-muted">
                    Nessuna conversazione. Contatta un professionista dalla pagina Cerca.
                  </p>
                ) : (
                  <div className="divide-y divide-white/5">
                    {selectedOther && !conversations.some((c) => c.other_user_id === selectedOther.id) && (
                      <button
                        type="button"
                        onClick={() => setSelectedOther(selectedOther)}
                        className="w-full px-4 py-3 text-left hover:bg-white/5 flex items-center justify-between border-b border-white/5"
                      >
                        <span className="font-medium text-brok-inverse truncate">{selectedOther.name}</span>
                        <span className="text-xs text-brok-muted">Nuova</span>
                      </button>
                    )}
                    {conversations.map((c) => (
                      <button
                        key={c.other_user_id}
                        type="button"
                        onClick={() => setSelectedOther({ id: c.other_user_id, name: c.other_user_name })}
                        className={`w-full px-4 py-3 text-left hover:bg-white/5 flex flex-col gap-0.5 ${
                          selectedOther?.id === c.other_user_id ? 'bg-brok/20' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-brok-inverse truncate">{c.other_user_name}</span>
                          {c.unread_count > 0 && (
                            <span className="shrink-0 w-5 h-5 rounded-full bg-brok text-white text-xs font-bold flex items-center justify-center">
                              {c.unread_count}
                            </span>
                          )}
                        </div>
                        {c.last_message && (
                          <p className="text-sm text-brok-muted truncate">{c.last_message}</p>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Thread messaggi */}
            <div className="flex-1 flex flex-col min-w-0">
              {selectedOther ? (
                <>
                  <div className="p-3 border-b border-white/10 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedOther(null)}
                      className="md:hidden p-1 text-brok-muted hover:text-brok-inverse"
                      aria-label="Indietro"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <span className="font-semibold text-brok-inverse">{selectedOther.name}</span>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-[300px]">
                    {messages.map((m) => {
                      const isMe = m.sender_id === currentUserId;
                      return (
                        <div
                          key={m.id}
                          className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[80%] px-4 py-2 rounded-2xl ${
                              isMe
                                ? 'bg-brok text-white rounded-br-md'
                                : 'bg-white/10 text-brok-inverse rounded-bl-md'
                            }`}
                          >
                            <p className="text-sm whitespace-pre-wrap break-words">{m.content}</p>
                            <p className={`text-xs mt-1 ${isMe ? 'text-brok-pale/90' : 'text-brok-muted'}`}>
                              {formatTime(m.created_at)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>
                  {error && (
                    <p className="px-4 py-2 text-sm text-red-400 bg-red-500/10">{error}</p>
                  )}
                  <div className="p-3 border-t border-white/10 flex gap-2">
                    <input
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
                      placeholder="Scrivi un messaggio..."
                      className="glass-field flex-1 py-3 rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={handleSend}
                      disabled={!newMessage.trim() || sending}
                      className="px-4 py-3 bg-brok text-white rounded-xl hover:bg-brok-hover disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Send className="w-5 h-5" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center p-8">
                  <p className="text-brok-muted text-center">
                    Seleziona una conversazione o contatta un professionista dalla pagina Cerca
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
