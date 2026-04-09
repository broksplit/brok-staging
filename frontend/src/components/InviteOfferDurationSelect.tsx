/** Giorni di validità dell'invito al team (offerta accettabile dal professionista). */
export const DEFAULT_OFFER_VALID_DAYS = 7;

const OPTIONS = [1, 3, 7, 14, 21, 30, 60, 90] as const;

type Props = {
  value: number;
  onChange: (days: number) => void;
  id?: string;
  className?: string;
};

export default function InviteOfferDurationSelect({ value, onChange, id, className }: Props) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-brok-inverse mb-1">
        Validità offerta
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="glass-field w-full py-2"
      >
        {OPTIONS.map((d) => (
          <option key={d} value={d}>
            {d} {d === 1 ? 'giorno' : 'giorni'}
          </option>
        ))}
      </select>
      <p className="mt-1 text-xs text-brok-muted">
        Tempo a disposizione del professionista per accettare o controproporre.
      </p>
    </div>
  );
}
