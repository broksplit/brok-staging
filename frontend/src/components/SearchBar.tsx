import { useCallback, useEffect, useRef, useState } from 'react';
import { searchSuggestions } from '../services/api';
import type { SkillSuggestionItem } from '../types';

interface SearchBarProps {
  selectedSkills: string[];
  onSkillsChange: (skills: string[]) => void;
  placeholder?: string;
}

export default function SearchBar({
  selectedSkills,
  onSkillsChange,
  placeholder = 'Cerca competenze (es. React, Figma, Logo design)...',
}: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SkillSuggestionItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchSuggestions = useCallback(async (q: string) => {
    if (!q.trim()) {
      setSuggestions([]);
      return;
    }
    setLoading(true);
    try {
      const res = await searchSuggestions(q);
      setSuggestions(res);
      setOpen(true);
    } catch {
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    debounceRef.current = setTimeout(() => fetchSuggestions(query), 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, fetchSuggestions]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const addSkill = (skill: string) => {
    if (selectedSkills.includes(skill)) return;
    onSkillsChange([...selectedSkills, skill]);
    setQuery('');
    setSuggestions([]);
    setOpen(false);
  };

  const removeSkill = (skill: string) => {
    onSkillsChange(selectedSkills.filter((s) => s !== skill));
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="glass-inset-row flex flex-wrap gap-2 p-2 min-h-[44px]">
        {selectedSkills.map((s) => (
          <span
            key={s}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brok/30 text-brok-inverse text-sm"
          >
            {s}
            <button
              type="button"
              onClick={() => removeSkill(s)}
              className="text-brok-inverse hover:text-brok font-bold leading-none"
              aria-label={`Rimuovi ${s}`}
            >
              ×
            </button>
          </span>
        ))}
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          placeholder={selectedSkills.length === 0 ? placeholder : 'Aggiungi altra skill...'}
          className="flex-1 min-w-[160px] px-2 py-1 border-0 focus:ring-0 focus:outline-none bg-transparent text-brok-inverse placeholder:text-brok-muted"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls="search-suggestions"
        />
      </div>

      {open && (suggestions.length > 0 || loading) && (
        <ul
          id="search-suggestions"
          className="absolute z-[9999] mt-1 w-full max-h-56 overflow-auto brok-popover"
        >
          {loading ? (
            <li className="px-4 py-3 text-sm text-brok-inverse">Ricerca...</li>
          ) : (
            suggestions.map((item) => (
              <li key={`${item.category}-${item.subcategory}-${item.skill}`}>
                <button
                  type="button"
                  onClick={() => addSkill(item.skill)}
                  className="w-full text-left px-4 py-2 hover:bg-white/10 text-brok-inverse"
                >
                  <span className="font-medium">{item.skill}</span>
                  <span className="ml-2 text-xs text-brok-muted">
                    {item.subcategory} · {item.category}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
