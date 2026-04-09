import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { syncStripeAccount } from '../services/api';

export default function StripeCallback() {
  const navigate = useNavigate();
  const [syncing, setSyncing] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await syncStripeAccount();
      } catch {
        // Continua comunque: il webhook potrebbe aggiornare in seguito
      } finally {
        if (!cancelled) setSyncing(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!syncing) {
      const timer = setTimeout(() => {
        navigate('/profile', { replace: true });
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [syncing, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="glass-card max-w-md w-full p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-brok/25 ring-1 ring-brok/35 flex items-center justify-center mx-auto mb-6">
          <Check className="w-8 h-8 text-brok" />
        </div>
        <h1 className="text-2xl font-bold text-brok-inverse mb-2">
          Account Stripe connesso con successo!
        </h1>
        <p className="text-brok-muted mb-6">
          Puoi ora ricevere i pagamenti dei tuoi progetti.
          {syncing ? ' Verifica in corso...' : ' Reindirizzamento al profilo...'}
        </p>
        <div className="animate-pulse text-sm text-brok-muted">
          {syncing ? 'Sincronizzazione account...' : 'Attendi...'}
        </div>
      </div>
    </div>
  );
}
