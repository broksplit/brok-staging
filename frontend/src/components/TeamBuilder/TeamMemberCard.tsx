import { calcBrokFee } from '../../lib/brokFee';
import type { TeamBuilderMember } from '../../types';

interface TeamMemberCardProps {
  member: TeamBuilderMember;
  totalAmount: number;
  onUpdate: (updates: Partial<TeamBuilderMember>) => void;
  onRemove: () => void;
}

const STEP_PCT = 5;

export default function TeamMemberCard({
  member,
  totalAmount,
  onUpdate,
  onRemove,
}: TeamMemberCardProps) {
  const grossAmount = totalAmount > 0 ? (totalAmount * member.percentage) / 100 : 0;
  const brokFee = calcBrokFee(grossAmount);
  const stripeFee = grossAmount * 0.012;
  const netAmount = grossAmount - brokFee - stripeFee;

  const decrement = () => {
    const next = Math.max(0, member.percentage - STEP_PCT);
    onUpdate({ percentage: next });
  };

  const increment = () => {
    const next = Math.min(100, member.percentage + STEP_PCT);
    onUpdate({ percentage: next });
  };

  return (
    <div className="glass-card p-4">
      <div className="flex justify-between items-start mb-3">
        <div className="flex gap-3">
          {member.avatar_url ? (
            <img
              src={member.avatar_url}
              alt={member.full_name}
              className="w-12 h-12 rounded-full object-cover ring-2 ring-brok/30"
            />
          ) : (
            <div className="w-12 h-12 rounded-full glass-avatar-placeholder flex items-center justify-center text-brok-muted font-semibold">
              {member.full_name ? member.full_name.charAt(0) : '?'}
            </div>
          )}
          <div>
            <p className="font-semibold text-brok-inverse">
              {member.full_name || member.email || 'Membro'}
            </p>
            {member.profession && member.city && (
              <p className="text-sm text-brok-muted">{member.profession} · {member.city}</p>
            )}
            {member.email && !member.user_id && (
              <p className="text-sm text-brok-muted">Invito: {member.email}</p>
            )}
            {member.invite_status && (
              <p className="text-xs text-amber-400 mt-1">
                {member.invite_status === 'pending' && '⏳ Invito inviato · in attesa di risposta'}
                {member.invite_status === 'countered' && '🔄 Controproposta in attesa dal capofila'}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="text-brok-muted hover:text-red-400 p-1"
          aria-label="Rimuovi"
        >
          ×
        </button>
      </div>

      <div className="flex items-center gap-2 mb-2">
        <span className="text-sm font-medium text-brok-inverse">Percentuale:</span>
        <button
          type="button"
          onClick={decrement}
          disabled={member.percentage <= 0}
          className="w-8 h-8 rounded border border-white/20 flex items-center justify-center hover:bg-white/10 text-brok-inverse disabled:opacity-40 disabled:cursor-not-allowed"
        >
          −
        </button>
        <input
          type="number"
          min={0}
          max={100}
          step={STEP_PCT}
          value={member.percentage}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            if (!isNaN(v)) onUpdate({ percentage: Math.max(0, Math.min(100, v)) });
          }}
          className="glass-field w-16 py-1 px-2 text-center rounded-md"
        />
        <span className="text-brok-muted">%</span>
        <button
          type="button"
          onClick={increment}
          disabled={member.percentage >= 100}
          className="w-8 h-8 rounded border border-white/20 flex items-center justify-center hover:bg-white/10 text-brok-inverse disabled:opacity-40 disabled:cursor-not-allowed"
        >
          +
        </button>
      </div>

      <div className="h-2 rounded-full bg-white/10 overflow-hidden mb-3">
        <div
          className="h-full bg-brok rounded-full transition-all"
          style={{ width: `${member.percentage}%` }}
        />
      </div>

      <p className="text-sm text-brok-inverse mb-1">
        €{grossAmount.toLocaleString('it-IT', { minimumFractionDigits: 2 })} lordo
      </p>
      <p className="text-xs text-brok-muted mb-2">
        Fee brøk: -€{brokFee.toLocaleString('it-IT', { minimumFractionDigits: 2 })} · Netto:{' '}
        €{netAmount.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
      </p>

      <div>
        <label className="block text-xs font-medium text-brok-inverse mb-1">
          Ruolo nel progetto
        </label>
        <input
          type="text"
          value={member.role}
          onChange={(e) => onUpdate({ role: e.target.value })}
          placeholder="Es. Lead Developer"
          className="glass-field w-full py-2 px-3 text-sm rounded-lg"
        />
      </div>
    </div>
  );
}
