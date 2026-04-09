import { calcBrokFee } from '../../lib/brokFee';
import TeamMemberCard from './TeamMemberCard';
import type { TeamBuilderMember } from '../../types';

interface TeamCompositionPanelProps {
  members: TeamBuilderMember[];
  totalAmount: number;
  currentUserName: string;
  currentUserAvatar?: string | null;
  onMembersChange: (members: TeamBuilderMember[]) => void;
}

export default function TeamCompositionPanel({
  members,
  totalAmount,
  currentUserName,
  currentUserAvatar,
  onMembersChange,
}: TeamCompositionPanelProps) {
  const sumCollaborators = members.reduce((acc, m) => acc + m.percentage, 0);
  const chiefPct = Math.max(0, 100 - sumCollaborators);
  const isOver = sumCollaborators > 100;
  const leadAmount = totalAmount > 0 && chiefPct > 0 ? (totalAmount * chiefPct) / 100 : 0;
  const leadBrokFee = calcBrokFee(leadAmount);
  const leadStripeFee = leadAmount * 0.012;
  const leadNet = leadAmount - leadBrokFee - leadStripeFee;

  const totalBrokFee = members.reduce((acc, m) => {
    const gross = (totalAmount * m.percentage) / 100;
    return acc + calcBrokFee(gross);
  }, 0) + (chiefPct > 0 ? leadBrokFee : 0);

  const totalStripeFee = members.reduce((acc, m) => {
    const gross = (totalAmount * m.percentage) / 100;
    return acc + gross * 0.012;
  }, 0) + (chiefPct > 0 ? leadStripeFee : 0);

  const totalDistributed = totalAmount - totalBrokFee - totalStripeFee;

  const updateMember = (index: number, updates: Partial<TeamBuilderMember>) => {
    const next = [...members];
    next[index] = { ...next[index], ...updates };
    onMembersChange(next);
  };

  const removeMember = (index: number) => {
    onMembersChange(members.filter((_, i) => i !== index));
  };

  const summaryParts: string[] = [];
  if (chiefPct > 0) summaryParts.push(`Tu (capofila): ${chiefPct.toFixed(0)}%`);
  members.forEach((m) => {
    if (m.percentage > 0) summaryParts.push(`${m.full_name || m.email || 'Membro'}: ${m.percentage.toFixed(0)}%`);
  });

  return (
    <div className="space-y-4">
      <div className="glass-card p-4">
        <h2 className="font-semibold text-brok-inverse mb-2">
          Il tuo team · {members.length} {members.length === 1 ? 'persona' : 'persone'}
        </h2>
        <div className="mb-2">
          <div className="flex justify-between text-sm text-brok-muted mb-1">
            <span>{summaryParts.length > 0 ? summaryParts.join(' · ') : '0% / 100%'}</span>
            {isOver && (
              <span className="text-red-400">Supera di {(sumCollaborators - 100).toFixed(1)}%</span>
            )}
          </div>
          <div className="h-3 rounded-full bg-white/10 overflow-hidden flex">
            {chiefPct > 0 && !isOver && (
              <div
                className="h-full bg-brok transition-all shrink-0"
                style={{ width: `${chiefPct}%` }}
              />
            )}
            {members.map((m, i) => (
              m.percentage > 0 && !isOver ? (
                <div
                  key={m.user_id || m.email || i}
                  className="h-full bg-brok/50 transition-all shrink-0"
                  style={{ width: `${m.percentage}%` }}
                />
              ) : null
            ))}
            {isOver && (
              <div
                className="h-full bg-red-500 rounded-full transition-all"
                style={{ width: '100%' }}
              />
            )}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {members.map((m, i) => (
          <TeamMemberCard
            key={m.user_id || m.email || i}
            member={m}
            totalAmount={totalAmount}
            onUpdate={(u) => updateMember(i, u)}
            onRemove={() => removeMember(i)}
          />
        ))}

        <div
          className={`rounded-xl border p-4 ${
            isOver
              ? 'border-red-500/30 bg-red-500/20'
              : chiefPct > 0
                ? 'border-white/10 bg-white/5'
                : 'border-white/12 bg-white/[0.05] backdrop-blur-md'
          }`}
        >
          <div className="flex gap-3">
            {currentUserAvatar ? (
              <img
                src={currentUserAvatar}
                alt={currentUserName}
                className="w-12 h-12 rounded-full object-cover ring-2 ring-brok/30"
              />
            ) : (
              <div className="w-12 h-12 rounded-full glass-avatar-placeholder flex items-center justify-center text-brok-muted font-semibold">
                {currentUserName.charAt(0)}
              </div>
            )}
            <div className="flex-1">
              <p className="font-semibold text-brok-inverse">Tu (capofila)</p>
              <p className="text-sm text-brok-muted">La tua quota residua</p>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden mt-2">
                <div
                  className="h-full bg-brok rounded-full"
                  style={{ width: `${chiefPct}%` }}
                />
              </div>
              <p className="text-sm text-brok-inverse mt-2">
                {chiefPct.toFixed(0)}% — €{leadNet.toLocaleString('it-IT', { minimumFractionDigits: 2 })} netto
              </p>
              <p className="text-xs text-brok-muted">(assegnato automaticamente)</p>
            </div>
          </div>
          {isOver && (
            <p className="mt-3 text-sm text-red-400">
              La somma supera 100%. Riduci le percentuali per salvare.
            </p>
          )}
        </div>
      </div>

      <div className="glass-card p-4 space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-brok-muted">Totale progetto:</span>
          <span className="font-medium text-brok-inverse">€{totalAmount.toLocaleString('it-IT', { minimumFractionDigits: 2 })}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-brok-muted">Fee brøk:</span>
          <span className="text-brok-inverse">-€{totalBrokFee.toLocaleString('it-IT', { minimumFractionDigits: 2 })}</span>
        </div>
        <div className="flex justify-between text-sm pt-2 border-t border-white/10">
          <span className="font-medium text-brok-inverse">Da distribuire:</span>
          <span className="font-semibold text-brok-inverse">€{totalDistributed.toLocaleString('it-IT', { minimumFractionDigits: 2 })}</span>
        </div>
      </div>
    </div>
  );
}
