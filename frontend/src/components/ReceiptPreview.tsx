import type { FeeBreakdownResponse } from '../types';

interface ReceiptPreviewProps {
  feeBreakdown: FeeBreakdownResponse;
}

export default function ReceiptPreview({ feeBreakdown }: ReceiptPreviewProps) {
  return (
    <div className="glass-card overflow-hidden shadow-lg shadow-black/10">
      <h2 className="font-semibold text-brok-inverse p-4 border-b border-white/10">
        Anteprima ricevuta
      </h2>
      <div className="p-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10 text-left text-brok-muted">
              <th className="py-2 pr-4">Membro</th>
              <th className="py-2 pr-4">Ruolo</th>
              <th className="py-2 pr-4">%</th>
              <th className="py-2 pr-4">Lordo</th>
              <th className="py-2 pr-4">Fee brøk</th>
              <th className="py-2 pr-4">Fee Stripe</th>
              <th className="py-2">Netto</th>
            </tr>
          </thead>
          <tbody>
            {feeBreakdown.members.map((m) => (
              <tr key={m.member_id} className="border-b border-white/10">
                <td className="py-2 pr-4 text-brok-inverse">{m.email || '-'}</td>
                <td className="py-2 pr-4 text-brok-muted">{m.role || '-'}</td>
                <td className="py-2 pr-4 text-brok-inverse">{m.percentage}%</td>
                <td className="py-2 pr-4 text-brok-inverse">
                  €{m.gross_amount.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </td>
                <td className="py-2 pr-4 text-brok-muted">
                  €{m.brok_fee.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </td>
                <td className="py-2 pr-4 text-brok-muted">
                  €{m.stripe_fee.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </td>
                <td className="py-2 font-medium text-brok-inverse">
                  €{m.net_amount.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 pt-4 border-t border-white/10 text-sm text-brok-muted">
          Totale: €{feeBreakdown.total_amount.toLocaleString('it-IT', { minimumFractionDigits: 2 })}{' '}
          | Fee brøk: €{feeBreakdown.total_brok_fee.toLocaleString('it-IT', { minimumFractionDigits: 2 })}{' '}
          | Fee Stripe: €{feeBreakdown.total_stripe_fee.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
        </div>
      </div>
    </div>
  );
}
