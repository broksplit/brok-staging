import { Link } from 'react-router-dom';
import StarRating from '../StarRating';
import type { UserSearchProfessionalItem } from '../../types';

interface ProfessionalPreviewDrawerProps {
  professional: UserSearchProfessionalItem | null;
  isInTeam: boolean;
  onClose: () => void;
  onAddToTeam: () => void;
}

export default function ProfessionalPreviewDrawer({
  professional,
  isInTeam,
  onClose,
  onAddToTeam,
}: ProfessionalPreviewDrawerProps) {
  if (!professional) return null;

  return (
    <>
      <div
        className="fixed inset-0 glass-scrim z-40"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="fixed right-0 top-0 bottom-0 w-full max-w-md brok-drawer z-50 overflow-y-auto">
        <div className="p-6">
          <div className="flex justify-between items-start mb-4">
            <h3 className="text-lg font-semibold text-brok-inverse">Profilo</h3>
            <button
              type="button"
              onClick={onClose}
              className="text-brok-muted hover:text-brok-inverse p-1"
              aria-label="Chiudi"
            >
              ×
            </button>
          </div>

          <div className="flex gap-4 mb-6">
            {professional.avatar_url ? (
              <img
                src={professional.avatar_url}
                alt={professional.full_name}
                className="w-20 h-20 rounded-full object-cover ring-2 ring-brok/30"
              />
            ) : (
              <div className="w-20 h-20 rounded-full glass-avatar-placeholder flex items-center justify-center text-2xl text-brok-muted font-semibold">
                {professional.full_name.charAt(0)}
              </div>
            )}
            <div>
              <h2 className="text-xl font-bold text-brok-inverse">
                {professional.full_name}
              </h2>
              {professional.profession && (
                <p className="text-brok-muted">{professional.profession}</p>
              )}
              {professional.city && (
                <p className="text-sm text-brok-muted">📍 {professional.city}</p>
              )}
              {professional.is_available && (
                <span className="inline-block mt-2 px-2 py-0.5 rounded-full text-xs font-medium bg-brok/30 text-brok">
                  Disponibile
                </span>
              )}
            </div>
          </div>

          {professional.hourly_rate != null && (
            <p className="text-lg font-semibold text-brok-inverse mb-4">
              €{professional.hourly_rate}/h
            </p>
          )}

          <h4 className="font-medium text-brok-inverse mb-2">Competenze</h4>
          <div className="flex flex-wrap gap-2 mb-6">
            {professional.top_skills.map((skill, i) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brok/10 border border-white/10 text-brok-inverse"
              >
                {skill}
                {professional.top_skill_ratings[i] != null && (
                  <StarRating
                    value={professional.top_skill_ratings[i]}
                    onChange={() => {}}
                    size="sm"
                    readonly
                  />
                )}
              </span>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            {professional.profile_slug && (
              <Link
                to={`/profile/${professional.profile_slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brok hover:text-brok-hover font-medium"
              >
                Vedi profilo completo →
              </Link>
            )}
            {!isInTeam && (
              <button
                type="button"
                onClick={onAddToTeam}
                className="w-full py-3 bg-brok text-white font-medium rounded-lg hover:bg-brok-hover"
              >
                Aggiungi al team
              </button>
            )}
            {isInTeam && (
              <span className="py-3 text-center text-brok font-medium">
                ✓ Già nel team
              </span>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
