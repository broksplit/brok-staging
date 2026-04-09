import { useEffect, useMemo, useState } from 'react';
import StarRating from './StarRating';
import GeoProfileEditor from './GeoProfileEditor';

import { getMyProfile, getSearchFilters, updateMyProfileSkills } from '../services/api';
import type { ProfessionalProfileMeWithSkills, SkillsCatalog } from '../types';

type SkillType = 'software' | 'specializzazione' | 'competenza_tecnica';

const SKILL_TYPE_ORDER: SkillType[] = ['software', 'specializzazione', 'competenza_tecnica'];

const SOFTWARE_KEYWORDS: string[] = [
  'photoshop',
  'illustrator',
  'in design',
  'indesign',
  'figma',
  'adobe xd',
  'xd',
  'sketch',
  'lightroom',
  'after effects',
  'premiere',
  'davinci',
  'canva',
  'coreldraw',
  'procreate',
  'blender',
  'cinema 4d',
  'after',
  'tableau',
  'power bi',
  'webflow',
  'wordpress',
  'flow',
];

const SPECIALIZATION_KEYWORDS: string[] = [
  'logo',
  'brand',
  'packaging',
  'sicurezza',
  'cybersecurity',
  'penetration',
  'gdpr',
  'audit',
  'infograf',
  'copywriting',
  'content writing',
  'ghostwriting',
  'storytelling',
  'comunicati',
  'sceneggiatura',
  'podcast',
  'voice',
  'doppiaggio',
  'editing editoriale',
  'social media',
  'seo',
  'sem',
  'google ads',
  'meta ads',
  'email marketing',
  'cro',
  'affiliate',
  'fundraising',
  'pitch deck',
  'project management',
  'agile',
  'scrum',
  'okr',
  'kpi',
];

function normalizeSkillForType(skill: string) {
  return (skill || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function inferSkillType(skill: string): SkillType {
  const s = normalizeSkillForType(skill);

  if (SOFTWARE_KEYWORDS.some((k) => s.includes(k))) return 'software';
  if (SPECIALIZATION_KEYWORDS.some((k) => s.includes(k))) return 'specializzazione';
  return 'competenza_tecnica';
}

function chipClassesForType(skillType: SkillType, selected: boolean) {
  const base = 'min-h-[44px] inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm';
  if (!selected) return `${base} border-2 border-brok/50 bg-white/[0.04] backdrop-blur-sm text-brok-inverse hover:border-brok hover:bg-brok/15`;

  if (skillType === 'software') return `${base} border-2 border-brok bg-brok/30 text-white font-semibold shadow-sm shadow-brok/20`;
  if (skillType === 'specializzazione') return `${base} border-2 border-brok bg-brok/30 text-white font-semibold shadow-sm shadow-brok/20`;
  return `${base} border-2 border-orange-500 bg-orange-500/30 text-orange-100 font-semibold shadow-sm shadow-orange-500/20`;
}

interface ProfileSkillEditorProps {
  onSaved?: () => void;
  /** Se false, nasconde la sezione geografica (usata quando è in una pagina con sezione Posizione separata) */
  showGeoSection?: boolean;
}

export default function ProfileSkillEditor({ onSaved, showGeoSection = true }: ProfileSkillEditorProps = {}) {
  const [loading, setLoading] = useState(true);
  const [catalog, setCatalog] = useState<SkillsCatalog>({});
  const [profile, setProfile] = useState<ProfessionalProfileMeWithSkills | null>(null);
  const [activeSkillType, setActiveSkillType] = useState<SkillType>('software');
  const [selectedBySkill, setSelectedBySkill] = useState<
    Record<string, { skill_type: SkillType; self_rating: number }>
  >({});

  const [category, setCategory] = useState<string>('');
  const [profession, setProfession] = useState<string>('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const c = await getSearchFilters();
        if (cancelled) return;
        setCatalog(c || {});

        try {
          const p = await getMyProfile();
          if (cancelled) return;
          setProfile(p);
        } catch (e) {
          const msg = e instanceof Error ? e.message : '';
          // Se il profilo non esiste ancora, va bene: lo creeremo al primo salvataggio competenze.
          if (msg.toLowerCase().includes('profilo professionista non trovato')) {
            setProfile(null);
            setSelectedBySkill({});
            setSuccess('Puoi iniziare a compilare le competenze: il profilo verrà creato al salvataggio.');
          } else if (!cancelled) {
            setError(msg || 'Errore nel caricamento del profilo');
          }
        }
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : 'Errore nel caricamento del profilo');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(() => Object.keys(catalog), [catalog]);
  const professions = useMemo(() => {
    if (!category) return [];
    return Object.keys(catalog[category] || {});
  }, [catalog, category]);

  // Default: imposta prima categoria/professione appena il catalogo e' disponibile.
  useEffect(() => {
    if (!catalog || categories.length === 0) return;
    if (!category) {
      const firstCategory = categories[0];
      setCategory(firstCategory);
    }
  }, [catalog, categories.length, category]);

  useEffect(() => {
    if (!category) return;
    if (!profession) {
      const firstProfession = Object.keys(catalog[category] || {})[0] || '';
      setProfession(firstProfession);
      return;
    }
    // Se la professione attuale non esiste piu' nel catalogo (cambi categoria), correggi.
    if (!Object.keys(catalog[category] || {}).includes(profession)) {
      const firstProfession = Object.keys(catalog[category] || {})[0] || '';
      setProfession(firstProfession);
    }
  }, [catalog, category, profession]);

  // Ricostruisci lo stato selezionato dalla persistenza per la coppia (category, profession).
  useEffect(() => {
    if (!profile) {
      setSelectedBySkill({});
      return;
    }
    const persisted = (profile.skills || []).filter(
      (s) => s.category === category && s.subcategory === profession,
    );

    const map: Record<string, { skill_type: SkillType; self_rating: number }> = {};
    for (const s of persisted) {
      map[s.skill] = {
        skill_type: s.skill_type as SkillType,
        self_rating: s.self_rating,
      };
    }
    setSelectedBySkill(map);
  }, [profile, category, profession]);

  const allSkillsInProfession = useMemo(() => {
    if (!category || !profession) return [];
    return catalog[category]?.[profession] || [];
  }, [catalog, category, profession]);

  const selectedSkillsOfActiveType = useMemo(() => {
    return Object.entries(selectedBySkill)
      .filter(([, v]) => v.skill_type === activeSkillType)
      .map(([skillName]) => skillName);
  }, [selectedBySkill, activeSkillType]);

  const skillsForActiveType = useMemo(() => {
    const inferred = allSkillsInProfession.filter((s) => inferSkillType(s) === activeSkillType);

    const seen = new Set<string>();
    const ordered: string[] = [];
    for (const s of inferred) {
      if (seen.has(s)) continue;
      seen.add(s);
      ordered.push(s);
    }
    for (const s of selectedSkillsOfActiveType) {
      if (seen.has(s)) continue;
      seen.add(s);
      ordered.push(s);
    }
    return ordered;
  }, [allSkillsInProfession, activeSkillType, selectedSkillsOfActiveType]);

  const toggleSkill = (skillName: string, skillType: SkillType) => {
    setError(null);
    setSuccess(null);
    setSelectedBySkill((prev) => {
      if (prev[skillName]) {
        const next = { ...prev };
        delete next[skillName];
        return next;
      }
      return { ...prev, [skillName]: { skill_type: skillType, self_rating: 3 } };
    });
  };

  const setSkillRating = (skillName: string, value: number) => {
    setSelectedBySkill((prev) => {
      const existing = prev[skillName];
      if (!existing) return prev;
      return {
        ...prev,
        [skillName]: {
          ...existing,
          self_rating: value,
        },
      };
    });
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      if (!category || !profession) {
        throw new Error('Seleziona categoria e professione prima di salvare.');
      }

      const skillsPayload = Object.entries(selectedBySkill).map(([skillName, v]) => ({
        skill: skillName,
        skill_type: v.skill_type,
        self_rating: v.self_rating,
      }));

      await updateMyProfileSkills({
        category,
        profession,
        skills: skillsPayload,
      });

      const p = await getMyProfile();
      setProfile(p);
      setSuccess('Competenze salvate correttamente.');
      onSaved?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Errore nel salvataggio');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-6">
        <div className="text-brok-muted text-sm">Caricamento competenze...</div>
      </div>
    );
  }

  return (
    <div className="rounded-xl">
      <h2 className="text-base font-semibold text-brok-inverse mb-4">Editor competenze</h2>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-500/20 text-red-400 text-sm border border-red-500/30" role="alert">
          {error}
        </div>
      )}
      {success && (
        <div className="mb-4 p-3 rounded-lg bg-brok/20 text-brok-inverse border border-brok/30 text-sm" role="status">
          {success}
        </div>
      )}

      <div className={`grid gap-6 ${showGeoSection ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
        <div>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-brok-inverse mb-1">Categoria</label>
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setProfession('');
                  }}
                  className="glass-field w-full py-2 px-2 rounded-md font-medium"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-brok-inverse mb-1">Professione</label>
                <select
                  value={profession}
                  onChange={(e) => {
                    setProfession(e.target.value);
                  }}
                  className="glass-field w-full py-2 px-2 rounded-md font-medium"
                >
                  {professions.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="glass-card rounded-lg overflow-hidden !p-0">
              <div className="flex divide-x divide-white/15 bg-black/25">
                {SKILL_TYPE_ORDER.map((t) => {
                  const active = activeSkillType === t;
                  const label =
                    t === 'software'
                      ? 'SOFTWARE'
                      : t === 'specializzazione'
                        ? 'SPECIALIZZAZIONI'
                        : 'COMPETENZE TECNICHE';
                  const classes = active
                    ? 'bg-brok text-white'
                    : 'text-brok-inverse hover:bg-white/10';
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setActiveSkillType(t)}
                      className={`flex-1 py-2 px-3 text-sm font-semibold ${classes}`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="p-3 bg-black/20">
                {skillsForActiveType.length === 0 ? (
                  <div className="text-sm text-brok-muted">Nessuna skill disponibile.</div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {skillsForActiveType.map((s) => {
                      const selected = Boolean(selectedBySkill[s]);
                      const rating = selectedBySkill[s]?.self_rating ?? 3;
                      const selectedType = selectedBySkill[s]?.skill_type ?? activeSkillType;

                      return (
                        <button
                          key={s}
                          type="button"
                          className={chipClassesForType(selectedType, selected)}
                          onClick={() => toggleSkill(s, activeSkillType)}
                          aria-pressed={selected}
                        >
                          <span
                            className={`inline-flex items-center justify-center rounded border w-6 h-6 text-xs shrink-0 ${
                              selected ? 'border-brok bg-brok/30 text-white' : 'border-white/20 bg-transparent text-transparent'
                            }`}
                            aria-hidden="true"
                          >
                            ✓
                          </span>
                          <span className="font-medium">{s}</span>

                          {selected && (
                            <div className="ml-1" onClick={(e) => e.stopPropagation()}>
                              <StarRating
                                value={rating}
                                onChange={(v) => setSkillRating(s, v)}
                                size="sm"
                              />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={save}
                disabled={saving || !category || !profession}
                className="px-4 py-2 bg-brok text-white rounded-lg font-medium hover:bg-brok-hover disabled:opacity-50"
              >
                {saving ? 'Salvataggio...' : 'Salva competenze'}
              </button>
            </div>

            <div className="pt-2">
              <h3 className="text-sm font-semibold text-brok-inverse mb-2">Le tue competenze selezionate</h3>

              {Object.keys(selectedBySkill).length === 0 ? (
                <div className="text-sm text-brok-muted">Nessuna skill selezionata.</div>
              ) : (
                <div className="space-y-3">
                  {SKILL_TYPE_ORDER.map((t) => {
                    const skillsOfType = Object.entries(selectedBySkill)
                      .filter(([, v]) => v.skill_type === t)
                      .map(([skillName]) => skillName);
                    if (skillsOfType.length === 0) return null;

                    return (
                      <div key={t}>
                        <div className="text-sm font-semibold text-brok-inverse mb-2">
                          {t === 'software'
                            ? `SOFTWARE (${skillsOfType.length})`
                            : t === 'specializzazione'
                              ? `SPECIALIZZAZIONI (${skillsOfType.length})`
                              : `COMPETENZE TECNICHE (${skillsOfType.length})`}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {skillsOfType.map((skillName) => {
                            const v = selectedBySkill[skillName];
                            return (
                              <div
                                key={skillName}
                                className={chipClassesForType(t, true)}
                                style={{ paddingRight: 10 }}
                              >
                                <span className="font-medium">{skillName}</span>
                                <StarRating value={v.self_rating} onChange={() => undefined} size="sm" readonly />
                                <button
                                  type="button"
                                  className="text-brok-muted hover:text-brok-inverse"
                                  onClick={() => toggleSkill(skillName, t)}
                                  aria-label={`Rimuovi ${skillName}`}
                                >
                                  x
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {showGeoSection && (
          <div>
            <h3 className="text-sm font-semibold text-brok-inverse mb-3">Copertura geografica</h3>
            <GeoProfileEditor
              initialCity={profile?.city ?? ''}
              initialLat={profile?.latitude ?? null}
              initialLon={profile?.longitude ?? null}
              initialRadius={profile?.search_radius_km ?? 50}
              onSave={async () => {
                try {
                  const p = await getMyProfile();
                  setProfile(p);
                } catch {
                  // ignore
                }
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

