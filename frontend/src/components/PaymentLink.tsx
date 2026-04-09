import { useState } from 'react';

interface PaymentLinkProps {
  url: string;
  projectTitle: string;
}

export default function PaymentLink({ url, projectTitle }: PaymentLinkProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleEmail = () => {
    const subject = encodeURIComponent(`Pagamento: ${projectTitle}`);
    const body = encodeURIComponent(
      `Ciao,\n\nEcco il link per effettuare il pagamento:\n\n${url}`
    );
    window.open(`mailto:?subject=${subject}&body=${body}`, '_blank');
  };

  return (
    <div className="glass-card p-5 shadow-lg shadow-black/10">
      <h2 className="font-semibold text-brok-inverse mb-2">Link di pagamento</h2>
      <p className="text-sm text-brok-muted mb-4">
        Invia questo link al cliente per effettuare il pagamento con carta o SEPA.
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          readOnly
          value={url}
          className="glass-field flex-1 min-w-0 py-2 text-sm rounded-lg"
        />
        <div className="flex gap-2">
          <button
            onClick={handleCopy}
            className="flex-1 sm:flex-none px-4 py-2 bg-brok text-white rounded-lg hover:bg-brok-hover text-sm font-medium"
          >
            {copied ? 'Copiato!' : 'Copia'}
          </button>
          <button
            onClick={handleEmail}
            className="flex-1 sm:flex-none px-4 py-2 border border-white/20 text-brok-inverse rounded-lg hover:bg-white/10 text-sm font-medium"
          >
            Email
          </button>
        </div>
      </div>
    </div>
  );
}
