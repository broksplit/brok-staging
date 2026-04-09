import { useMemo, useState } from 'react';

export type StarRatingSize = 'sm' | 'md';

interface StarRatingProps {
  value: number; // 1-5 (non esiste 0)
  onChange: (value: number) => void;
  size?: StarRatingSize; // sm per inline nei chip, md per dettaglio
  readonly?: boolean;
}

const ratingMeta: Record<number, { label: string }> = {
  1: { label: '1 = Base' },
  2: { label: '2 = Elementare' },
  3: { label: '3 = Intermedio' },
  4: { label: '4 = Avanzato' },
  5: { label: '5 = Esperto' },
};

export default function StarRating({
  value,
  onChange,
  size = 'md',
  readonly = false,
}: StarRatingProps) {
  const [hoverValue, setHoverValue] = useState<number | null>(null);

  const effectiveValue = hoverValue ?? value;

  const containerClass =
    size === 'sm'
      ? // Mobile: target >= 44px. Desktop: compatto.
        'flex items-center gap-1'
      : 'flex items-center gap-1';

  const starButtonClass =
    size === 'sm'
      ? // default (mobile)
        'w-11 h-11 md:w-7 md:h-7 rounded-md flex items-center justify-center'
      : 'w-11 h-11 md:w-8 md:h-8 rounded-md flex items-center justify-center';

  const starClass =
    size === 'sm'
      ? 'text-[20px] md:text-[16px] leading-none'
      : 'text-[22px] leading-none';

  const stars = useMemo(() => [1, 2, 3, 4, 5], []);

  return (
    <div className={containerClass} role="radiogroup" aria-label="Valutazione competenza">
      {stars.map((i) => {
        const filled = effectiveValue >= i;
        const colorClass = filled ? 'text-[#FBBF24]' : 'text-white/30';

        const title = ratingMeta[i]?.label ?? `Valutazione ${i}`;

        return (
          <button
            key={i}
            type="button"
            className={starButtonClass}
            title={title}
            aria-label={`Imposta valutazione a ${i}`}
            aria-checked={value === i}
            role="radio"
            disabled={readonly}
            onMouseEnter={() => setHoverValue(i)}
            onMouseLeave={() => setHoverValue(null)}
            onFocus={() => setHoverValue(i)}
            onBlur={() => setHoverValue(null)}
            onClick={() => {
              if (readonly) return;
              onChange(i);
            }}
          >
            <span className={`${starClass} ${colorClass}`} aria-hidden="true">
              ★
            </span>
          </button>
        );
      })}
    </div>
  );
}

