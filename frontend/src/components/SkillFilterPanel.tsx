import { useMemo, useState } from 'react';
import type { SkillsCatalog } from '../types';

interface SkillFilterPanelProps {
  catalog: SkillsCatalog;
  selectedCategories: string[];
  selectedSubcategories: string[];
  selectedSkills: string[];
  onFiltersChange: (params: {
    categories: string[];
    subcategories: string[];
    skills: string[];
  }) => void;
  onlyAvailable: boolean;
  onOnlyAvailableChange: (v: boolean) => void;
  minRating: number | null;
  onMinRatingChange: (v: number | null) => void;
}

export default function SkillFilterPanel({
  catalog,
  selectedCategories,
  selectedSubcategories,
  selectedSkills,
  onFiltersChange,
  onlyAvailable,
  onOnlyAvailableChange,
  minRating,
  onMinRatingChange,
}: SkillFilterPanelProps) {
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);

  const categories = useMemo(() => Object.keys(catalog), [catalog]);

  const toggleSubcategory = (_cat: string, sub: string) => {
    const next = selectedSubcategories.includes(sub)
      ? selectedSubcategories.filter((s) => s !== sub)
      : [...selectedSubcategories, sub];
    onFiltersChange({ categories: selectedCategories, subcategories: next, skills: selectedSkills });
  };

  const toggleSkill = (skill: string) => {
    const next = selectedSkills.includes(skill)
      ? selectedSkills.filter((s) => s !== skill)
      : [...selectedSkills, skill];
    onFiltersChange({ categories: selectedCategories, subcategories: selectedSubcategories, skills: next });
  };

  const selectedCount =
    selectedCategories.length + selectedSubcategories.length + selectedSkills.length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-brok-inverse">Opzioni</span>
        {selectedCount > 0 && (
          <span className="text-xs text-brok-muted font-medium">{selectedCount} attivi</span>
        )}
      </div>

      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={onlyAvailable}
          onChange={(e) => onOnlyAvailableChange(e.target.checked)}
          className="rounded border-white/25 text-brok accent-brok bg-white/[0.06]"
        />
        <span className="text-sm text-brok-inverse">Solo disponibili</span>
      </label>

      <div>
        <label className="block text-sm font-medium text-brok-inverse mb-2">
          Rating minimo
        </label>
        <select
          value={minRating ?? ''}
          onChange={(e) => onMinRatingChange(e.target.value ? parseInt(e.target.value, 10) : null)}
          className="glass-field w-full py-2 px-3 rounded-lg"
        >
          <option value="">Nessuno</option>
          {[1, 2, 3, 4, 5].map((r) => (
            <option key={r} value={r}>
              ≥ {r} {r === 1 ? 'stella' : 'stelle'}
            </option>
          ))}
        </select>
      </div>

      <div className="border border-white/10 rounded-xl divide-y divide-white/10 overflow-hidden bg-white/5 backdrop-blur-sm">
        {categories.map((cat) => {
          const subs = catalog[cat] ?? {};
          const subKeys = Object.keys(subs);
          const isExpanded = expandedCategory === cat;

          return (
            <div key={cat}>
              <button
                type="button"
                onClick={() => setExpandedCategory(isExpanded ? null : cat)}
                className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-white/5 transition"
              >
                <span className="font-medium text-brok-inverse">{cat}</span>
                <span className="text-brok-muted font-bold">{isExpanded ? '−' : '+'}</span>
              </button>
              {isExpanded && (
                <div className="px-4 pb-4 pt-1 space-y-2 bg-white/5">
                  {subKeys.map((sub) => {
                    const skills = subs[sub] ?? [];
                    return (
                      <div key={sub} className="pl-2 border-l-2 border-brok/50">
                        <label className="flex items-center gap-2 cursor-pointer mb-1">
                          <input
                            type="checkbox"
                            checked={selectedSubcategories.includes(sub)}
                            onChange={() => toggleSubcategory(cat, sub)}
                            className="rounded border-white/25 text-brok accent-brok bg-white/[0.06]"
                          />
                          <span className="text-sm font-medium text-brok-inverse">{sub}</span>
                        </label>
                        <div className="flex flex-wrap gap-2 ml-5">
                          {skills.slice(0, 12).map((skill) => (
                            <label
                              key={skill}
                              className="flex items-center gap-1 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={selectedSkills.includes(skill)}
                                onChange={() => toggleSkill(skill)}
                                className="rounded border-white/25 text-brok accent-brok bg-white/[0.06]"
                              />
                              <span className="text-xs text-brok-inverse">{skill}</span>
                            </label>
                          ))}
                          {skills.length > 12 && (
                            <span className="text-xs text-brok-muted">+{skills.length - 12}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
