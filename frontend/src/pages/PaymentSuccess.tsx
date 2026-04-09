import { useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';

export default function PaymentSuccess() {
  const [searchParams] = useSearchParams();
  const projectId = searchParams.get('project_id');

  useEffect(() => {
    document.title = 'Pagamento completato - brøk';
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="glass-card max-w-md w-full p-8 text-center shadow-2xl shadow-black/40">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-brok/25 text-brok-mid mb-6 ring-1 ring-brok/40">
          <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M5 13l4 4L19 7"
            />
          </svg>
        </div>
        <h1 className="text-2xl font-bold text-brok-inverse mb-2">Pagamento completato</h1>
        <p className="text-brok-muted mb-6 leading-relaxed">
          Il pagamento è stato effettuato con successo. Riceverai una conferma via email.
        </p>
        {projectId && (
          <Link to={`/projects/${projectId}`} className="glass-btn-primary inline-block px-6 py-3 rounded-xl">
            Vai al progetto
          </Link>
        )}
        <p className="mt-6">
          <Link to="/dashboard" className="text-brok-mid hover:text-brok-inverse text-sm font-medium transition-colors">
            Torna alla Dashboard
          </Link>
        </p>
      </div>
    </div>
  );
}
