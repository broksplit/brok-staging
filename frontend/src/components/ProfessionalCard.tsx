import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import StarRating from './StarRating';
import { getAssetUrl } from '../services/api';
import type { ProfessionalSearchResult } from '../types';
import type { Project } from '../types';

interface ProfessionalCardProps {
  professional: ProfessionalSearchResult;
  projects?: Project[];
  onAddToProject?: (userId: string, projectId: string) => void | Promise<void>;
}

export default function ProfessionalCard({ professional, projects = [], onAddToProject }: ProfessionalCardProps) {
  const navigate = useNavigate();
  const [showAddModal, setShowAddModal] = useState(false);
  const [addingToProject, setAddingToProject] = useState<string | null>(null);

  const draftProjects = projects.filter((p) => p.status === 'draft');
  const projectsWithSpace = draftProjects.filter((p) => {
    const used = p.team_members.reduce((s, m) => s + m.percentage, 0);
    return used < 100 && !p.team_members.some((m) => m.user_id === professional.user_id);
  });
  const skillsToShow = professional.skills.slice(0, 4);
  const remainingCount = professional.skills.length - 4;

  return (
    <div className="glass-card glass-card-interactive overflow-hidden hover:border-brok-mid/35">
      <div className="p-4 flex flex-col sm:flex-row gap-4">
        <div className="flex-shrink-0">
          {professional.avatar_url ? (
            <img
              src={getAssetUrl(professional.avatar_url) || professional.avatar_url}
              alt={professional.full_name}
              className="w-14 h-14 rounded-full object-cover ring-2 ring-brok/30"
            />
          ) : (
            <div className="w-14 h-14 rounded-full glass-avatar-placeholder flex items-center justify-center text-brok-muted font-semibold">
              {professional.full_name.charAt(0)}
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-1">
            <div>
              <Link
                to={professional.profile_slug ? `/profile/${professional.profile_slug}` : '#'}
                className="font-semibold text-brok-inverse hover:text-brok"
              >
                {professional.full_name}
              </Link>
              {(professional.primary_profession || professional.skills?.[0]?.subcategory) && (
                <p className="text-sm text-brok-muted">
                  {professional.primary_profession || professional.skills[0].subcategory}
                </p>
              )}
            </div>
            <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-brok/20 text-brok-inverse shrink-0">
              {professional.distance_km.toFixed(1)} km
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            {professional.is_available ? (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-brok/30 text-brok">
                ✅ Disponibile
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-white/5 text-brok-muted">
                Non disponibile
              </span>
            )}
          </div>
          {professional.city && (
            <p className="text-sm text-brok-muted mb-2">📍 {professional.city}</p>
          )}
          {professional.hourly_rate != null && (
            <p className="text-sm font-medium text-brok-inverse mb-2">
              €{Number(professional.hourly_rate).toLocaleString('it-IT', { minimumFractionDigits: 2 })}/h
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            {skillsToShow.map((s) => (
              <span
                key={`${s.skill}-${s.self_rating}`}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-brok/10 border border-white/10 text-brok-inverse text-xs"
              >
                {s.skill}
                <StarRating
                  value={s.self_rating}
                  onChange={() => {}}
                  size="sm"
                  readonly
                />
              </span>
            ))}
            {remainingCount > 0 && (
              <span className="px-2 py-1 rounded-lg bg-white/5 text-brok-muted text-xs">
                +{remainingCount} altre
              </span>
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                navigate(`/chat?with=${encodeURIComponent(professional.user_id)}&name=${encodeURIComponent(professional.full_name)}`)
              }
              className="px-4 py-2 text-sm font-semibold border border-white/30 text-brok-inverse rounded-lg hover:bg-white/10 transition"
            >
              💬 Contatta
            </button>
            {onAddToProject && (
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="px-4 py-2 text-sm font-semibold text-brok border-2 border-brok/50 rounded-lg hover:bg-brok/20 hover:border-brok transition"
              >
                + Aggiungi al team
              </button>
            )}
          </div>
        </div>
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center glass-scrim p-4">
          <div className="brok-panel rounded-2xl p-6 max-w-md w-full max-h-[85vh] overflow-auto shadow-2xl shadow-black/50">
            <h3 className="font-semibold text-brok-inverse mb-2">Aggiungi {professional.full_name}</h3>
            <p className="text-sm text-brok-muted mb-4">
              Crea un nuovo progetto o aggiungilo a uno esistente.
            </p>

            <button
              type="button"
              onClick={() => {
                setShowAddModal(false);
                navigate('/projects/new', { state: { addProfessional: professional } });
              }}
              className="w-full py-3 px-4 bg-brok text-white font-medium rounded-xl hover:bg-brok-hover mb-3"
            >
              + Nuovo progetto
            </button>

            {projectsWithSpace.length > 0 ? (
              <div className="mb-4">
                <p className="text-xs font-medium text-brok-muted mb-2">Progetti in bozza</p>
                <div className="space-y-2">
                  {projectsWithSpace.map((proj) => {
                    const used = proj.team_members.reduce((s, m) => s + m.percentage, 0);
                    const remaining = Math.round(100 - used);
                    return (
                      <button
                        key={proj.id}
                        type="button"
                        disabled={addingToProject !== null}
                        onClick={async () => {
                          if (!onAddToProject) return;
                          setAddingToProject(proj.id);
                          try {
                            await onAddToProject(professional.user_id, proj.id);
                          } finally {
                            setAddingToProject(null);
                          }
                        }}
                        className="w-full py-2.5 px-4 text-left rounded-lg border border-white/10 hover:bg-white/10 text-brok-inverse disabled:opacity-50 flex justify-between items-center"
                      >
                        <span className="truncate">{proj.title}</span>
                        <span className="text-xs text-brok-muted shrink-0 ml-2">
                          {remaining}% libero
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : draftProjects.length > 0 ? (
              <p className="text-xs text-amber-400 mb-3">
                I tuoi progetti in bozza hanno già il team completo (100%).
              </p>
            ) : (
              <p className="text-xs text-brok-muted mb-3">
                Nessun progetto in bozza. Crea un nuovo progetto.
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="w-full py-2 text-brok-muted hover:text-brok font-medium"
            >
              Annulla
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
