import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Logo from '../components/Logo';
import StarRating from '../components/StarRating';
import { getProfileBySlug, getAssetUrl } from '../services/api';
import type { ProfessionalProfilePublic } from '../types';

export default function PublicProfile() {
  const { slug } = useParams<{ slug: string }>();
  const [profile, setProfile] = useState<ProfessionalProfilePublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) {
      setError('Slug mancante');
      setLoading(false);
      return;
    }
    getProfileBySlug(slug)
      .then(setProfile)
      .catch((e) => setError(e instanceof Error ? e.message : 'Errore'))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-brok-muted">Caricamento...</p>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-red-400">{error ?? 'Profilo non trovato'}</p>
        <Link to="/search" className="text-brok hover:text-brok-hover">
          Torna alla ricerca
        </Link>
        <Link to="/dashboard" className="text-brok-muted hover:text-brok-inverse">
          Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="brok-chrome border-b border-white/[0.08]">
        <div className="max-w-3xl mx-auto px-4 py-4 flex justify-between items-center">
          <Logo height={32} dark />
          <Link
            to="/search"
            className="text-sm text-brok-muted hover:text-brok-inverse"
          >
            ← Cerca professionisti
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8">
        <div className="glass-card overflow-hidden shadow-lg shadow-black/20">
          <div className="p-6">
            <div className="flex flex-col sm:flex-row gap-6">
              <div className="flex-shrink-0">
                {profile.avatar_url ? (
                  <img
                    src={getAssetUrl(profile.avatar_url) || profile.avatar_url}
                    alt={profile.full_name}
                    className="w-24 h-24 rounded-full object-cover ring-2 ring-brok/30"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-full glass-avatar-placeholder flex items-center justify-center text-2xl text-brok-muted font-semibold">
                    {profile.full_name.charAt(0)}
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <h1 className="text-2xl font-bold text-brok-inverse">
                  {profile.full_name}
                </h1>
                {(profile.primary_profession || profile.city) && (
                  <p className="text-brok-muted mt-1">
                    {[profile.primary_profession, profile.city].filter(Boolean).join(' · ')}
                  </p>
                )}
                {profile.is_available ? (
                  <span className="inline-block mt-2 px-2.5 py-0.5 rounded-full text-xs font-medium bg-brok/30 text-brok">
                    Disponibile
                  </span>
                ) : (
                  <span className="inline-block mt-2 px-2.5 py-0.5 rounded-full text-xs font-medium bg-white/5 text-brok-muted">
                    Non disponibile
                  </span>
                )}
                {profile.hourly_rate != null && (
                  <p className="mt-2 text-lg font-semibold text-brok-inverse">
                    €{Number(profile.hourly_rate).toLocaleString('it-IT', {
                      minimumFractionDigits: 2,
                    })}
                    /h
                  </p>
                )}
              </div>
            </div>

            {profile.bio && (
              <div className="mt-6 pt-6 border-t border-white/10">
                <h2 className="font-semibold text-brok-inverse mb-2">Bio</h2>
                <p className="text-brok-muted whitespace-pre-wrap">{profile.bio}</p>
              </div>
            )}

            {profile.availability_note && (
              <div className="mt-4">
                <p className="text-sm text-brok-muted italic">
                  {profile.availability_note}
                </p>
              </div>
            )}

            <div className="mt-6 pt-6 border-t border-white/10">
              <h2 className="font-semibold text-brok-inverse mb-3">Competenze</h2>
              <div className="flex flex-wrap gap-2">
                {profile.skills.map((s) => (
                  <span
                    key={`${s.category}-${s.subcategory}-${s.skill}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brok/10 border border-white/10 text-brok-inverse text-sm"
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
              </div>
            </div>

            {(profile.portfolio_url || profile.linkedin_url) && (
              <div className="mt-6 pt-6 border-t border-white/10 flex flex-wrap gap-4">
                {profile.portfolio_url && (
                  <a
                    href={profile.portfolio_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-brok hover:text-brok-hover font-medium"
                  >
                    Portfolio →
                  </a>
                )}
                {profile.linkedin_url && (
                  <a
                    href={profile.linkedin_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-brok hover:text-brok-hover font-medium"
                  >
                    LinkedIn →
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
