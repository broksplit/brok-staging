import { useEffect, useState } from 'react';
import ProfessionalSearchPanel from './ProfessionalSearchPanel';
import TeamCompositionPanel from './TeamCompositionPanel';
import type { TeamBuilderMember, UserSearchProfessionalItem } from '../../types';

export interface TeamBuilderProps {
  totalAmount: number;
  currentUserId: string;
  currentUserName: string;
  currentUserAvatar?: string | null;
  members: TeamBuilderMember[];
  onTeamChange: (members: TeamBuilderMember[]) => void;
}

function professionalToMember(p: UserSearchProfessionalItem, percentage = 0): TeamBuilderMember {
  return {
    user_id: p.user_id,
    full_name: p.full_name,
    percentage,
    role: '',
    profile_slug: p.profile_slug,
    avatar_url: p.avatar_url,
    profession: p.profession,
    city: p.city,
  };
}

export default function TeamBuilder({
  totalAmount,
  currentUserId,
  currentUserName,
  currentUserAvatar,
  members,
  onTeamChange,
}: TeamBuilderProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterChips, setFilterChips] = useState<string[]>([]);
  const [mobileStep, setMobileStep] = useState<1 | 2>(1);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const handleAddToTeam = (p: UserSearchProfessionalItem) => {
    if (members.some((m) => m.user_id === p.user_id)) return;
    onTeamChange([...members, professionalToMember(p, 0)]);
  };

  const handleInviteByEmail = (email: string) => {
    if (members.some((m) => m.email === email)) return;
    onTeamChange([
      ...members,
      {
        full_name: '',
        email,
        percentage: 0,
        role: '',
      },
    ]);
  };

  const searchPanel = (
    <div className="glass-card p-4 shadow-lg shadow-black/10">
      <h2 className="font-semibold text-brok-inverse mb-4">Cerca professionisti</h2>
      <ProfessionalSearchPanel
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        filterChips={filterChips}
        onFilterChipsChange={setFilterChips}
        teamMembers={members}
        onAddToTeam={handleAddToTeam}
        onInviteByEmail={handleInviteByEmail}
        excludeUserId={currentUserId}
      />
    </div>
  );

  const teamPanel = (
    <div className="space-y-4">
      <TeamCompositionPanel
        members={members}
        totalAmount={totalAmount}
        currentUserName={currentUserName}
        currentUserAvatar={currentUserAvatar}
        onMembersChange={onTeamChange}
      />
    </div>
  );

  if (isMobile) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMobileStep(mobileStep === 1 ? 2 : 1)}
            className="text-brok text-sm font-medium"
          >
            {mobileStep === 1 ? '← Team' : '← Cerca'}
          </button>
          <span className="text-sm text-brok-muted">
            STEP {mobileStep} DI 2
          </span>
          <button
            type="button"
            onClick={() => setMobileStep(mobileStep === 1 ? 2 : 1)}
            className="text-brok text-sm font-medium"
          >
            {mobileStep === 1 ? 'Avanti →' : 'Indietro'}
          </button>
        </div>
        {mobileStep === 1 ? searchPanel : teamPanel}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <aside className="lg:col-span-1">{searchPanel}</aside>
      <div className="lg:col-span-1">{teamPanel}</div>
    </div>
  );
}
