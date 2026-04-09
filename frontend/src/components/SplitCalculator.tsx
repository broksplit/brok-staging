import { useMemo, useState } from 'react';
import { searchUsers } from '../services/api';
import type { UserSearchResult } from '../types';

interface Member {
  user_id?: string;
  user_name?: string;
  email: string;
  percentage: number;
  role: string;
}

interface SplitCalculatorProps {
  totalAmount: number;
  members: Member[];
  onChange: (members: Member[]) => void;
}

function calculateFees(amount: number) {
  let brokRate = 0.01;
  if (amount < 5000) brokRate = 0.015;
  else if (amount <= 50000) brokRate = 0.012;
  const brokFee = amount * brokRate;
  const stripeFee = amount * 0.012;
  return { brokFee, stripeFee, net: amount - brokFee - stripeFee };
}

export default function SplitCalculator({
  totalAmount,
  members,
  onChange,
}: SplitCalculatorProps) {
  const [searchResults, setSearchResults] = useState<Record<number, UserSearchResult[]>>({});
  const totalPct = members.reduce((acc, m) => acc + m.percentage, 0);
  const remainderPct = Math.max(0, 100 - totalPct);

  const rows = useMemo(() => {
    return members.map((m, i) => {
      const gross = totalAmount > 0 ? (totalAmount * m.percentage) / 100 : 0;
      const { brokFee, stripeFee, net } = calculateFees(gross);
      return {
        ...m,
        index: i,
        gross,
        brokFee,
        stripeFee,
        net,
      };
    });
  }, [members, totalAmount]);

  const addMember = () => {
    onChange([...members, { email: '', percentage: remainderPct || 0, role: '' }]);
  };

  const updateMember = (index: number, updates: Partial<Member>) => {
    const next = [...members];
    next[index] = { ...next[index], ...updates };
    onChange(next);
  };

  const onSearchUser = async (index: number, q: string) => {
    if (!q.trim()) {
      setSearchResults((prev) => ({ ...prev, [index]: [] }));
      return;
    }
    const found = await searchUsers({ q });
    setSearchResults((prev) => ({ ...prev, [index]: found }));
  };

  const removeMember = (index: number) => {
    onChange(members.filter((_, i) => i !== index));
  };

  const leadAmount =
    totalAmount > 0 && remainderPct > 0 ? (totalAmount * remainderPct) / 100 : 0;
  const leadFees = calculateFees(leadAmount);

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6">
      <div className="flex justify-between items-center mb-4">
        <h2 className="font-semibold text-slate-900">Split del team</h2>
        <button
          type="button"
          onClick={addMember}
          className="text-sm text-brok font-medium hover:underline"
        >
          + Aggiungi membro
        </button>
      </div>

      <div className="text-sm text-slate-600 mb-4">
        Somma percentuali: <strong>{totalPct.toFixed(1)}%</strong>
        {remainderPct > 0 && (
          <span className="ml-2 text-amber-600">
            (la differenza {remainderPct.toFixed(1)}% resta al capofila)
          </span>
        )}
      </div>

      {totalPct > 100 && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 text-red-700 text-sm">
          La somma non può superare 100%
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-slate-600">
              <th className="py-2 pr-4">Collaboratore registrato</th>
              <th className="py-2 pr-4">Ruolo</th>
              <th className="py-2 pr-4 w-24">%</th>
              <th className="py-2 pr-4">Lordo</th>
              <th className="py-2 pr-4">Fee brøk</th>
              <th className="py-2 pr-4">Netto</th>
              <th className="py-2"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.index} className="border-b border-slate-100">
                <td className="py-3 pr-4">
                  <input
                    type="text"
                    value={row.user_name ? `${row.user_name} (${row.email})` : row.email}
                    onChange={(e) => {
                      updateMember(row.index, {
                        user_id: undefined,
                        user_name: undefined,
                        email: e.target.value,
                      });
                      void onSearchUser(row.index, e.target.value);
                    }}
                    placeholder="Cerca per nome, email, competenze..."
                    className="w-full px-2 py-1 rounded border border-slate-200 text-slate-900"
                  />
                  {searchResults[row.index] && searchResults[row.index].length > 0 && (
                    <div className="mt-1 border border-slate-200 rounded bg-white shadow-sm max-h-36 overflow-auto">
                      {searchResults[row.index].map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            updateMember(row.index, {
                              user_id: u.id,
                              user_name: u.full_name,
                              email: u.email,
                            });
                            setSearchResults((prev) => ({ ...prev, [row.index]: [] }));
                          }}
                          className="w-full text-left px-2 py-1 hover:bg-slate-50"
                        >
                          <div className="text-slate-900 text-sm">{u.full_name} - {u.email}</div>
                          <div className="text-xs text-slate-500">
                            {u.profession_type || 'Professionista'} • {u.location_city || 'N/D'}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </td>
                <td className="py-3 pr-4">
                  <input
                    type="text"
                    value={row.role}
                    onChange={(e) => updateMember(row.index, { role: e.target.value })}
                    placeholder="Designer"
                    className="w-full px-2 py-1 rounded border border-slate-200 text-slate-900"
                  />
                </td>
                <td className="py-3 pr-4">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={row.percentage}
                    onChange={(e) =>
                      updateMember(row.index, { percentage: parseFloat(e.target.value) || 0 })
                    }
                    className="w-20 px-2 py-1 rounded border border-slate-200 text-slate-900"
                  />
                </td>
                <td className="py-3 pr-4 text-slate-700">
                  €{row.gross.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </td>
                <td className="py-3 pr-4 text-slate-500">
                  €{row.brokFee.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </td>
                <td className="py-3 pr-4 font-medium text-slate-900">
                  €{row.net.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </td>
                <td className="py-3">
                  <button
                    type="button"
                    onClick={() => removeMember(row.index)}
                    className="text-red-600 hover:text-red-700 text-xs"
                  >
                    Rimuovi
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {remainderPct > 0 && totalAmount > 0 && (
        <div className="mt-4 p-4 rounded-lg bg-slate-50 border border-slate-200">
          <p className="text-sm font-medium text-slate-700">
            Capofila (differenza {remainderPct.toFixed(1)}%): €
            {leadAmount.toLocaleString('it-IT', { minimumFractionDigits: 2 })} lordo → €
            {leadFees.net.toLocaleString('it-IT', { minimumFractionDigits: 2 })} netto
          </p>
        </div>
      )}
    </div>
  );
}
