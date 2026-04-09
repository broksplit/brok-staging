import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { getStripeOnboardingLink } from '../services/api';

export default function StripeRefresh() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRetry = async () => {
    setLoading(true);
    setError('');
    try {
      const { url } = await getStripeOnboardingLink();
      if (url) {
        window.location.href = url;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Errore');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="glass-card max-w-md w-full p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-amber-500/15 ring-1 ring-amber-500/30 flex items-center justify-center mx-auto mb-6">
          <RefreshCw className="w-8 h-8 text-amber-400" />
        </div>
        <h1 className="text-2xl font-bold text-brok-inverse mb-2">
          Completare l'onboarding Stripe
        </h1>
        <p className="text-brok-muted mb-6">
          L&apos;onboarding non è stato completato. Riprova per collegare il tuo account Stripe e ricevere i pagamenti.
        </p>
        {error && (
          <p className="text-red-400 text-sm mb-4">{error}</p>
        )}
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={handleRetry}
            disabled={loading}
            className="glass-btn-primary px-6 py-3 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Caricamento...' : 'Riprova'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="glass-btn px-6 py-3 rounded-xl"
          >
            Torna alla Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
