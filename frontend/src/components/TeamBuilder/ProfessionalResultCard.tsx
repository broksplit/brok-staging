import StarRating from '../StarRating';
import type { UserSearchProfessionalItem } from '../../types';

interface ProfessionalResultCardProps {
  professional: UserSearchProfessionalItem;
  isInTeam: boolean;
  onAdd: () => void;
  onCardClick: () => void;
}

export default function ProfessionalResultCard({
  professional,
  isInTeam,
  onAdd,
  onCardClick,
}: ProfessionalResultCardProps) {
  const skillsToShow = professional.top_skills.slice(0, 3);
  const ratings = professional.top_skill_ratings;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onCardClick}
      onKeyDown={(e) => (e.key === 'Enter' ? onCardClick() : null)}
      className="glass-card glass-card-interactive p-4 cursor-pointer text-left"
    >
      <div className="flex gap-3">
        <div className="flex-shrink-0">
          {professional.avatar_url ? (
            <img
              src={professional.avatar_url}
              alt={professional.full_name}
              className="w-12 h-12 rounded-full object-cover ring-2 ring-brok/30"
            />
          ) : (
            <div className="w-12 h-12 rounded-full glass-avatar-placeholder flex items-center justify-center text-brok-muted font-semibold">
              {professional.full_name.charAt(0)}
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-semibold text-brok-inverse">{professional.full_name}</p>
              {professional.profession && (
                <p className="text-sm text-brok-muted">{professional.profession}</p>
              )}
            </div>
            {isInTeam ? (
              <span className="flex-shrink-0 px-2 py-1 rounded-lg text-xs font-medium bg-brok/30 text-brok">
                ✓ Nel team
              </span>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAdd();
                }}
                className="flex-shrink-0 px-3 py-1.5 text-sm font-medium text-brok hover:bg-brok/20 rounded-lg border border-white/20"
              >
                +
              </button>
            )}
          </div>
          {professional.city && (
            <p className="text-xs text-brok-muted mt-0.5">📍 {professional.city}</p>
          )}
          <div className="flex flex-wrap gap-1.5 mt-2">
            {skillsToShow.map((skill, i) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-brok/10 text-brok-inverse text-xs"
              >
                {skill}
                {ratings[i] != null && (
                  <StarRating
                    value={ratings[i]}
                    onChange={() => {}}
                    size="sm"
                    readonly
                  />
                )}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2 mt-2 text-xs text-brok-muted">
            {professional.hourly_rate != null && (
              <span>💶 €{professional.hourly_rate}/h</span>
            )}
            {professional.is_available && (
              <span className="text-brok">✅ Disponibile</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
