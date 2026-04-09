import { useCallback, useEffect, useRef, useState } from 'react';
import { searchProfessionalsForTeam } from '../../services/api';
import ProfessionalPreviewDrawer from './ProfessionalPreviewDrawer';
import ProfessionalResultCard from './ProfessionalResultCard';
import type { TeamBuilderMember, UserSearchProfessionalItem } from '../../types';
import { EMAIL_HINT, isValidEmailFormat } from '../../utils/validation';

const SUGGESTED_CHIPS = ['React', 'Figma', 'Milano'];

interface ProfessionalSearchPanelProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  filterChips: string[];
  onFilterChipsChange: (chips: string[]) => void;
  teamMembers: TeamBuilderMember[];
  onAddToTeam: (p: UserSearchProfessionalItem) => void;
  onInviteByEmail?: (email: string) => void;
  excludeUserId: string;
}

export default function ProfessionalSearchPanel({
  searchQuery,
  onSearchChange,
  filterChips,
  onFilterChipsChange,
  teamMembers,
  onAddToTeam,
  onInviteByEmail,
  excludeUserId,
}: ProfessionalSearchPanelProps) {
  const [results, setResults] = useState<UserSearchProfessionalItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [previewProfessional, setPreviewProfessional] = useState<UserSearchProfessionalItem | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteEmailError, setInviteEmailError] = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const teamUserIds = new Set(teamMembers.filter((m) => m.user_id).map((m) => m.user_id!));

  const runSearch = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    setLoading(true);
    try {
      const items = await searchProfessionalsForTeam(trimmed);
      setResults(items.filter((u) => u.user_id !== excludeUserId));
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, [excludeUserId]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runSearch(searchQuery), 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [searchQuery, runSearch]);

  const addChip = (chip: string) => {
    if (!filterChips.includes(chip)) {
      onFilterChipsChange([...filterChips, chip]);
      const combined = [searchQuery, chip].filter(Boolean).join(' ');
      onSearchChange(combined);
    }
  };

  const removeChip = (chip: string) => {
    onFilterChipsChange(filterChips.filter((c) => c !== chip));
  };

  const handleAddByEmail = () => {
    const email = inviteEmail.trim();
    if (!email || !onInviteByEmail) return;
    if (!isValidEmailFormat(email)) {
      setInviteEmailError(EMAIL_HINT);
      return;
    }
    setInviteEmailError('');
    onInviteByEmail(email);
    setInviteEmail('');
  };

  const hasSearched = searchQuery.trim().length > 0;
  const showEmptyState = hasSearched && !loading && results.length === 0;

  return (
    <div className="space-y-4">
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="Cerca per nome, skill o città"
        className="glass-field w-full py-2 placeholder:text-brok-muted"
      />

      <div className="flex flex-wrap gap-2">
        {SUGGESTED_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => addChip(chip)}
            className="px-3 py-1 rounded-full text-sm border border-white/20 text-brok-inverse hover:bg-white/10"
          >
            + {chip}
          </button>
        ))}
        {filterChips.map((chip) => (
          <span
            key={chip}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-brok/30 text-brok-inverse text-sm"
          >
            {chip}
            <button
              type="button"
              onClick={() => removeChip(chip)}
              className="hover:text-brok"
              aria-label={`Rimuovi ${chip}`}
            >
              ×
            </button>
          </span>
        ))}
      </div>

      {!hasSearched && (
        <p className="text-sm text-slate-500 py-8 text-center">
          Cerca un professionista per nome, competenza o città
        </p>
      )}

      {loading && (
        <p className="text-sm text-brok-muted py-8 text-center">Ricerca...</p>
      )}

      {showEmptyState && (
        <div className="space-y-3 py-4">
          <p className="text-sm text-brok-muted text-center">
            Nessun professionista trovato. Puoi invitarlo via email ↓
          </p>
          {onInviteByEmail && (
            <div className="space-y-1">
              <div className="flex gap-2">
                <input
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={inviteEmail}
                  onChange={(e) => {
                    setInviteEmail(e.target.value);
                    if (inviteEmailError) setInviteEmailError('');
                  }}
                  onBlur={() =>
                    setInviteEmailError(
                      inviteEmail.trim() && !isValidEmailFormat(inviteEmail) ? EMAIL_HINT : ''
                    )
                  }
                  aria-invalid={Boolean(inviteEmailError)}
                  placeholder="email@esempio.it"
                  className={`glass-field flex-1 py-2 px-3 rounded-lg ${inviteEmailError ? 'ring-2 ring-red-500/50' : ''}`}
                />
                <button
                  type="button"
                  onClick={handleAddByEmail}
                  disabled={!inviteEmail.trim()}
                  className="px-4 py-2 bg-brok text-white rounded-lg hover:bg-brok-hover disabled:opacity-50"
                >
                  Invita
                </button>
              </div>
              {inviteEmailError && (
                <p className="text-sm text-red-400" role="alert">
                  {inviteEmailError}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {hasSearched && !loading && results.length > 0 && (
        <div className="space-y-3 max-h-[400px] overflow-y-auto">
          {results.map((p) => (
            <ProfessionalResultCard
              key={p.user_id}
              professional={p}
              isInTeam={teamUserIds.has(p.user_id)}
              onAdd={() => onAddToTeam(p)}
              onCardClick={() => setPreviewProfessional(p)}
            />
          ))}
        </div>
      )}

      {previewProfessional && (
        <ProfessionalPreviewDrawer
          professional={previewProfessional}
          isInTeam={teamUserIds.has(previewProfessional.user_id)}
          onClose={() => setPreviewProfessional(null)}
          onAddToTeam={() => {
            onAddToTeam(previewProfessional);
            setPreviewProfessional(null);
          }}
        />
      )}
    </div>
  );
}
