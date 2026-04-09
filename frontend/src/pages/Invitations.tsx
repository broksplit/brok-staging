import { useCallback, useEffect, useState } from 'react';
import {
  listReceivedInvitations,
  acceptInvitation,
  declineInvitation,
  counterInvitation,
} from '../services/api';
import type { ReceivedInvitationItem } from '../types';
import { Link } from 'react-router-dom';

export default function Invitations() {
  const [items, setItems] = useState<ReceivedInvitationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [counterOpen, setCounterOpen] = useState<string | null>(null);
  const [counterPct, setCounterPct] = useState('');
  const [counterMsg, setCounterMsg] = useState('');
  const [acting, setActing] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    listReceivedInvitations()
      .then(setItems)
      .catch((e) => setErr(e instanceof Error ? e.message : 'Impossibile caricare gli inviti'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const active = items.filter((i) => i.status === 'pending' || i.status === 'countered');
  const archive = items.filter((i) => !['pending', 'countered'].includes(i.status));

  const handleAccept = async (id: string) => {
    setActing(id);
    setErr('');
    try {
      await acceptInvitation(id);
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Errore');
    } finally {
      setActing(null);
    }
  };

  const handleDecline = async (id: string) => {
    setActing(id);
    setErr('');
    try {
      await declineInvitation(id);
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Errore');
    } finally {
      setActing(null);
    }
  };

  const handleCounterSubmit = async (id: string) => {
    const v = parseFloat(counterPct.replace(',', '.'));
    if (isNaN(v) || v <= 0 || v > 100) {
      setErr('Percentuale non valida');
      return;
    }
    setActing(id);
    setErr('');
    try {
      await counterInvitation(id, {
        counter_percentage: v,
        response_message: counterMsg.trim() || undefined,
      });
      setCounterOpen(null);
      setCounterPct('');
      setCounterMsg('');
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Errore');
    } finally {
      setActing(null);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-brok-inverse mb-2">Le tue proposte di collaborazione</h1>
      <p className="text-sm text-brok-muted mb-8">
        Inviti ricevuti dai capofila. Accetta, rifiuta o controproponi la percentuale.
      </p>

      {err && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">
          {err}
        </div>
      )}

      {loading ? (
        <div className="animate-pulse text-brok-muted">Caricamento...</div>
      ) : (
        <>
          <h2 className="text-lg font-semibold text-brok-inverse mb-3">Da gestire</h2>
          <div className="space-y-4 mb-10">
            {active.length === 0 && (
              <p className="text-brok-muted text-sm">Nessun invito in sospeso.</p>
            )}
            {active.map((inv) => (
              <div
                key={inv.id}
                className="glass-card p-5 shadow-lg shadow-black/10"
              >
                <div className="flex justify-between items-start gap-2 mb-2">
                  <div>
                    <p className="font-semibold text-brok-inverse">{inv.project.title}</p>
                    <p className="text-sm text-brok-muted">
                      da {inv.project.chief_name} · capofila
                    </p>
                  </div>
                  <span className="text-xs text-amber-400 whitespace-nowrap">
                    {inv.status === 'countered' ? 'Controproposta' : 'In attesa'}
                  </span>
                </div>
                <p className="text-sm text-brok-inverse mb-2">
                  💰 {inv.proposed_percentage}% → €
                  {Number(inv.proposed_amount ?? 0).toLocaleString('it-IT', {
                    minimumFractionDigits: 2,
                  })}{' '}
                  (netto €
                  {Number(inv.net_amount ?? 0).toLocaleString('it-IT', {
                    minimumFractionDigits: 2,
                  })}
                  )
                </p>
                {inv.role && <p className="text-sm text-brok-muted">🎯 {inv.role}</p>}
                {inv.message && (
                  <p className="text-sm text-brok-inverse mt-2 italic">&quot;{inv.message}&quot;</p>
                )}
                {inv.project.required_skills?.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-3">
                    {inv.project.required_skills.map((s) => (
                      <span
                        key={s}
                        className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-brok-muted"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 mt-4">
                  {inv.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        disabled={acting === inv.id}
                        onClick={() => handleAccept(inv.id)}
                        className="px-4 py-2 rounded-lg bg-brok text-white text-sm font-medium hover:bg-brok-mid disabled:opacity-50"
                      >
                        Accetta
                      </button>
                      <button
                        type="button"
                        disabled={acting === inv.id}
                        onClick={() => {
                          setCounterOpen(inv.id);
                          setCounterPct(String(inv.proposed_percentage));
                        }}
                        className="px-4 py-2 rounded-lg border border-white/20 text-brok-inverse text-sm hover:bg-white/5"
                      >
                        Controproponi
                      </button>
                      <button
                        type="button"
                        disabled={acting === inv.id}
                        onClick={() => handleDecline(inv.id)}
                        className="px-4 py-2 rounded-lg text-red-400 text-sm hover:underline"
                      >
                        Rifiuta
                      </button>
                    </>
                  )}
                  {inv.status === 'countered' && (
                    <p className="text-sm text-brok-muted">
                      Hai inviato una controproposta. Il capofila risponderà dal progetto.
                    </p>
                  )}
                </div>

                {counterOpen === inv.id && (
                  <div className="mt-4 p-4 rounded-lg border border-brok/40 bg-brok-dark/50">
                    <p className="text-sm font-medium text-brok-inverse mb-2">Controproposta</p>
                    <label className="block text-xs text-brok-muted mb-1">La tua percentuale (%)</label>
                    <input
                      type="text"
                      value={counterPct}
                      onChange={(e) => setCounterPct(e.target.value)}
                      className="glass-field w-24 py-2 px-3 rounded-md mb-2"
                    />
                    <textarea
                      value={counterMsg}
                      onChange={(e) => setCounterMsg(e.target.value)}
                      placeholder="Messaggio (opzionale)"
                      rows={2}
                      className="glass-field w-full py-2 px-3 text-sm rounded-md mb-2"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleCounterSubmit(inv.id)}
                        disabled={acting === inv.id}
                        className="px-3 py-1.5 rounded bg-brok text-white text-sm"
                      >
                        Invia controproposta
                      </button>
                      <button
                        type="button"
                        onClick={() => setCounterOpen(null)}
                        className="px-3 py-1.5 text-sm text-brok-muted"
                      >
                        Annulla
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <h2 className="text-lg font-semibold text-brok-inverse mb-3">Archivio</h2>
          <div className="space-y-2">
            {archive.length === 0 && <p className="text-brok-muted text-sm">Nessun invito archiviato.</p>}
            {archive.map((inv) => (
              <div
                key={inv.id}
                className="flex justify-between items-center rounded-lg border border-white/5 px-4 py-3 text-sm"
              >
                <span className="text-brok-inverse">{inv.project.title}</span>
                <span className="text-brok-muted">
                  {inv.status === 'accepted' && '✅ Accettato'}
                  {inv.status === 'declined' && '❌ Rifiutato'}
                  {inv.status === 'expired' && '⏱ Scaduto'}
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      <Link to="/dashboard" className="inline-block mt-8 text-sm text-brok hover:underline">
        ← Dashboard
      </Link>
    </div>
  );
}
