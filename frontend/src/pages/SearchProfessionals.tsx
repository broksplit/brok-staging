import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Filter, MapPin, X } from 'lucide-react';
import GeoFilter from '../components/GeoFilter';
import ProfessionalCard from '../components/ProfessionalCard';
import SkillFilterPanel from '../components/SkillFilterPanel';
import { geoReverse, getSearchFilters, listProjects, searchProfessionals } from '../services/api';
import type {
  ProfessionalSearchResponse,
  ProfessionalSearchResult,
  SkillsCatalog,
} from '../types';

const GLASS =
  'backdrop-blur-xl bg-white/5 border border-white/10 shadow-2xl shadow-black/20';

export default function SearchProfessionals() {
  const navigate = useNavigate();
  const [searching, setSearching] = useState(false);
  const [catalog, setCatalog] = useState<SkillsCatalog>({});

  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [cityLabel, setCityLabel] = useState('');
  const [maxDistanceKm, setMaxDistanceKm] = useState(100);

  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedSubcategories, setSelectedSubcategories] = useState<string[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [nameQuery, setNameQuery] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [minRating, setMinRating] = useState<number | null>(null);
  const [showFilters, setShowFilters] = useState(true);

  const [results, setResults] = useState<ProfessionalSearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [projects, setProjects] = useState<import('../types').Project[]>([]);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    listProjects().then(setProjects).catch(() => setProjects([]));
  }, []);

  useEffect(() => {
    getSearchFilters().then(setCatalog).catch(() => setCatalog({}));
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setLatitude(lat);
        setLongitude(lon);
        try {
          const res = await geoReverse(lat, lon);
          setCityLabel(res.city || 'Posizione attuale');
        } catch {
          setCityLabel('Posizione attuale');
        }
      },
      () => setCityLabel(''),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  const runSearch = useCallback(
    async (page = 1) => {
      if (latitude == null || longitude == null) {
        setError('Inserisci una città o usa la tua posizione per cercare.');
        return;
      }
      setSearching(true);
      setError(null);
      try {
        const res = await searchProfessionals({
          latitude,
          longitude,
          name: nameQuery.trim() || undefined,
          categories: selectedCategories,
          subcategories: selectedSubcategories,
          skills: selectedSkills,
          min_rating: minRating ?? undefined,
          only_available: onlyAvailable,
          max_distance_km: maxDistanceKm,
          page,
          page_size: 20,
        });
        setResults(res);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Errore nella ricerca');
      } finally {
        setSearching(false);
      }
    },
    [
      latitude,
      longitude,
      nameQuery,
      selectedCategories,
      selectedSubcategories,
      selectedSkills,
      minRating,
      onlyAvailable,
      maxDistanceKm,
    ]
  );

  // Auto-search quando abbiamo posizione e filtri
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (latitude == null || longitude == null) return;
    debounceRef.current = setTimeout(() => runSearch(1), 350);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [
    runSearch,
    latitude,
    longitude,
    nameQuery,
    selectedCategories,
    selectedSubcategories,
    selectedSkills,
    minRating,
    onlyAvailable,
    maxDistanceKm,
  ]);

  const handleFiltersChange = useCallback(
    (p: { categories: string[]; subcategories: string[]; skills: string[] }) => {
      setSelectedCategories(p.categories);
      setSelectedSubcategories(p.subcategories);
      setSelectedSkills(p.skills);
    },
    []
  );

  const removeCity = () => {
    setCityLabel('');
    setLatitude(null);
    setLongitude(null);
    setResults(null);
  };

  const clearAllFilters = () => {
    setSelectedCategories([]);
    setSelectedSubcategories([]);
    setSelectedSkills([]);
    setNameQuery('');
    setOnlyAvailable(false);
    setMinRating(null);
  };

  const hasActiveFilters =
    selectedCategories.length > 0 ||
    selectedSubcategories.length > 0 ||
    selectedSkills.length > 0 ||
    nameQuery.trim() ||
    onlyAvailable ||
    minRating != null;

  return (
    <div className="min-h-screen relative overflow-hidden">
      {/* Liquid glass background accent */}
      <div
        className="fixed inset-0 pointer-events-none"
        aria-hidden
      >
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-brok/20 rounded-full blur-[120px] -translate-y-1/2" />
        <div className="absolute bottom-0 right-1/4 w-80 h-80 bg-emerald-500/10 rounded-full blur-[100px] translate-y-1/2" />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 py-6 md:py-8">
        <h1 className="text-2xl md:text-3xl font-bold text-brok-inverse mb-6 tracking-tight">
          Cerca professionisti
        </h1>

        {/* Top bar: Location + raggio 100km */}
        <div
          className={`flex flex-col lg:flex-row gap-4 mb-6 ${GLASS} rounded-2xl p-4`}
        >
          <div className="flex-1 flex flex-wrap items-center gap-3">
            {cityLabel ? (
              <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 border border-white/10 text-brok-inverse font-medium">
                <MapPin className="w-4 h-4 text-brok" />
                {cityLabel}
                <button
                  type="button"
                  onClick={removeCity}
                  className="p-1 rounded-lg hover:bg-white/20 transition"
                  aria-label="Rimuovi città"
                >
                  <X className="w-4 h-4" />
                </button>
              </span>
            ) : (
              <div className="min-w-[200px]">
                <GeoFilter
                  latitude={latitude}
                  longitude={longitude}
                  onCoordinatesChange={(lat, lon) => {
                    setLatitude(lat);
                    setLongitude(lon);
                  }}
                  onCityLabel={setCityLabel}
                  maxDistanceKm={maxDistanceKm}
                  onMaxDistanceChange={(v) => setMaxDistanceKm(v ?? 100)}
                  compact
                />
              </div>
            )}
            <span className="px-4 py-2.5 rounded-xl bg-brok/30 border border-brok/40 text-brok-inverse font-semibold text-sm">
              Raggio {maxDistanceKm} km
            </span>
            {searching && (
              <span className="text-sm text-brok-muted animate-pulse">Ricerca in corso...</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className={`lg:hidden flex items-center gap-2 px-4 py-2.5 rounded-xl border transition ${GLASS}`}
            >
              <Filter className="w-4 h-4" />
              {hasActiveFilters ? (
                <span className="text-brok font-medium">Filtri attivi</span>
              ) : (
                <span>Filtri</span>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-6">
          {/* Sidebar filtri progressivi - Liquid glass */}
          <aside
            className={`lg:w-72 shrink-0 ${GLASS} rounded-2xl p-5 transition-all ${
              showFilters ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-brok-inverse">Affina ricerca</h2>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-xs text-brok hover:underline"
                >
                  Azzera
                </button>
              )}
            </div>
            <div className="mb-4">
              <label className="block text-xs font-medium text-brok-muted mb-1.5">
                Distanza max
              </label>
              <input
                type="range"
                min={25}
                max={200}
                step={25}
                value={maxDistanceKm}
                onChange={(e) => setMaxDistanceKm(parseInt(e.target.value, 10))}
                className="w-full accent-brok"
              />
              <p className="text-xs text-brok-inverse mt-1">{maxDistanceKm} km</p>
            </div>
            <div className="mb-4">
              <label className="block text-xs font-medium text-brok-muted mb-1.5">
                Nome
              </label>
              <input
                type="text"
                value={nameQuery}
                onChange={(e) => setNameQuery(e.target.value)}
                placeholder="es. Mario Rossi"
                className="w-full px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-brok-inverse placeholder:text-brok-muted text-sm focus:ring-2 focus:ring-brok/50 focus:border-brok/50 transition"
              />
            </div>
            {Object.keys(catalog).length > 0 && (
              <SkillFilterPanel
                catalog={catalog}
                selectedCategories={selectedCategories}
                selectedSubcategories={selectedSubcategories}
                selectedSkills={selectedSkills}
                onFiltersChange={handleFiltersChange}
                onlyAvailable={onlyAvailable}
                onOnlyAvailableChange={setOnlyAvailable}
                minRating={minRating}
                onMinRatingChange={setMinRating}
              />
            )}
          </aside>

          {/* Risultati */}
          <main className="flex-1 min-w-0">
            {error && (
              <div
                className={`mb-4 p-4 rounded-2xl bg-red-500/10 text-red-400 border border-red-500/20 backdrop-blur-sm ${GLASS}`}
              >
                {error}
              </div>
            )}

            {!results && !error && (
              <div
                className={`py-24 text-center rounded-2xl ${GLASS}`}
              >
                <p className="text-brok-inverse/80 text-lg">
                  Collaboratori nel raggio di {maxDistanceKm} km
                </p>
                <p className="text-brok-muted text-sm mt-2">
                  {!cityLabel
                    ? 'Abilita la posizione o inserisci una città per vedere i risultati'
                    : 'Caricamento...'}
                </p>
              </div>
            )}

            {results && (
              <div className="space-y-4">
                {results.total === 0 && (
                  <div
                    className={`p-6 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 ${GLASS}`}
                  >
                    Nessun risultato. Prova ad ampliare il raggio, deselezionare
                    &quot;Solo disponibili&quot; o rimuovere alcuni filtri.
                  </div>
                )}
                <p className="text-sm font-medium text-brok-muted">
                  {results.total} {results.total === 1 ? 'risultato' : 'risultati'}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {results.results.map((p: ProfessionalSearchResult) => (
                    <div key={p.user_id} className={GLASS + ' rounded-2xl overflow-hidden'}>
                      <ProfessionalCard
                        professional={p}
                        projects={projects.filter((pr) => pr.status === 'draft')}
                        onAddToProject={async (userId, projectId) => {
                          const proj = projects.find((pr) => pr.id === projectId);
                          const used = proj?.team_members.reduce((s, m) => s + m.percentage, 0) ?? 0;
                          const pct = Math.max(0, Math.round(100 - used));
                          const { addTeamMember } = await import('../services/api');
                          await addTeamMember(projectId, {
                            user_id: userId,
                            percentage: pct || 0,
                            role: '',
                          });
                          navigate(`/projects/${projectId}`);
                        }}
                      />
                    </div>
                  ))}
                </div>

                {results.total > 20 && (
                  <div className="flex justify-center gap-2 pt-6">
                    {results.page > 1 && (
                      <button
                        type="button"
                        onClick={() => runSearch(results.page - 1)}
                        className={`px-5 py-2.5 rounded-xl font-medium transition ${GLASS}`}
                      >
                        ← Indietro
                      </button>
                    )}
                    {results.page * 20 < results.total && (
                      <button
                        type="button"
                        onClick={() => runSearch(results.page + 1)}
                        className="px-5 py-2.5 bg-brok text-white font-semibold rounded-xl hover:bg-brok-hover transition"
                      >
                        Avanti →
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
