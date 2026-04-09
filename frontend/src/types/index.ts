export interface User {
  id: string;
  email: string;
  full_name: string;
  profession_type: string | null;
  skills: string[];
  location_city: string | null;
  location_region: string | null;
  location_country: string | null;
  stripe_account_id: string | null;
  stripe_account_status: string;
  vat_number: string | null;
  is_forfettario: boolean;
}

export interface UserSearchResult {
  id: string;
  full_name: string;
  email: string;
  profession_type: string | null;
  skills: string[];
  location_city: string | null;
  location_region: string | null;
}

/** Risultato ricerca rapida per Team Builder (GET /users/search) */
export interface UserSearchProfessionalItem {
  user_id: string;
  full_name: string;
  profile_slug: string | null;
  avatar_url: string | null;
  city: string | null;
  top_skills: string[];
  top_skill_ratings: number[];
  hourly_rate: number | null;
  is_available: boolean;
  profession: string | null;
}

/** Membro team nella composizione (stato locale TeamBuilder) */
export interface TeamBuilderMember {
  user_id?: string;
  full_name: string;
  email?: string;
  percentage: number;
  role: string;
  profile_slug?: string | null;
  avatar_url?: string | null;
  profession?: string | null;
  city?: string | null;
  /** Invito in attesa (solo capofila / modifica progetto) */
  invitation_id?: string;
  invite_status?: string;
  invite_expires_at?: string;
}

export interface TeamMember {
  id: string;
  project_id: string;
  user_id: string | null;
  user_name?: string | null;
  invited_email: string | null;
  percentage: number;
  amount: number | null;
  role: string | null;
  status: string;
  invitation_id?: string | null;
  membership_status?: string;
}

export interface ProjectInvitationBrief {
  id: string;
  invited_user_id: string;
  invited_user_name: string;
  invited_user_avatar: string | null;
  proposed_percentage: number;
  proposed_amount: number | null;
  role: string | null;
  message: string | null;
  status: string;
  counter_percentage: number | null;
  response_message: string | null;
  expires_at: string;
  created_at: string;
  responded_at: string | null;
  position_slot_id?: string | null;
}

export interface PositionSlotBrief {
  id: string;
  macro_category: string;
  specific_role: string | null;
  percentage: number;
  status: string;
  sort_order: number;
}

/** Candidato con proposta in € (opzionale) o default alla quota % della posizione. */
export interface CandidateWithOffer {
  user: UserSearchProfessionalItem;
  /** Importo lordo personalizzato; vuoto = usa la percentuale massima della posizione. */
  grossEuro: string;
}

/** Bozza posizione nella creazione progetto (wizard). */
export interface ProjectPositionDraft {
  localKey: string;
  macro_category: string;
  specific_role: string;
  percentage: number;
  candidates: CandidateWithOffer[];
}

export interface ReceivedInvitationItem {
  id: string;
  project: {
    id: string;
    title: string;
    description: string | null;
    total_amount: number;
    chief_name: string;
    chief_avatar: string | null;
    required_skills: string[];
  };
  proposed_percentage: number;
  proposed_amount: number | null;
  net_amount: number | null;
  role: string | null;
  message: string | null;
  status: string;
  expires_at: string;
  created_at: string;
}

export type ProjectDocumentCategory =
  | 'contratto'
  | 'brief'
  | 'consegna'
  | 'fattura'
  | 'immagine'
  | 'cad'
  | 'altro';

export interface ProjectDocumentUploader {
  id: string;
  full_name: string;
  avatar_url: string | null;
}

export interface ProjectDocument {
  id: string;
  filename: string;
  display_name: string | null;
  file_size: number;
  mime_type: string;
  file_category: ProjectDocumentCategory;
  description: string | null;
  uploaded_by: ProjectDocumentUploader;
  visible_to: 'team' | 'chief_only';
  preview_available: boolean;
  created_at: string;
}

export interface TimelineActor {
  id: string;
  full_name: string;
  avatar_url: string | null;
}

/** Voce unificata GET /projects/:id/timeline */
export type TimelineEntry =
  | {
      entry_type: 'event';
      id: string;
      event_type: string;
      title: string;
      description: string | null;
      actor: TimelineActor | null;
      metadata: Record<string, unknown> | null;
      created_at: string;
    }
  | {
      entry_type: 'milestone';
      id: string;
      title: string;
      description: string | null;
      due_date: string | null;
      is_completed: boolean;
      completed_at: string | null;
      completed_by: TimelineActor | null;
      created_by: TimelineActor | null;
      created_at: string;
    };

export interface Project {
  id: string;
  title: string;
  description: string | null;
  lead_id: string;
  total_amount: number;
  status: 'draft' | 'active' | 'paid' | 'cancelled' | 'failed';
  payment_link: string | null;
  client_name: string | null;
  client_email: string | null;
  created_at: string;
  is_express: boolean;
  team_members: TeamMember[];
  team_invitations?: ProjectInvitationBrief[];
  position_slots?: PositionSlotBrief[];
}

export interface MemberFeeBreakdown {
  member_id: string;
  email: string | null;
  role: string | null;
  percentage: number;
  gross_amount: number;
  brok_fee: number;
  stripe_fee: number;
  net_amount: number;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  related_project_id: string | null;
  read_at: string | null;
  created_at: string;
}

export interface FeeBreakdownResponse {
  total_amount: number;
  total_brok_fee: number;
  total_stripe_fee: number;
  members: MemberFeeBreakdown[];
}

export interface ProfessionalSkillItem {
  category: string;
  subcategory: string;
  skill: string;
  skill_type: string;
  self_rating: number;
}

export interface ProfessionalProfileMeWithSkills {
  user_id: string;
  profile_slug: string | null;
  bio: string | null;
  hourly_rate: number | null;
  phone: string | null;

  tax_regime: string | null;
  ateco_code: string | null;
  has_vat: boolean | null;
  primary_category: string | null;
  primary_profession: string | null;

  city: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
  search_radius_km: number | null;

  is_available: boolean;
  availability_note: string | null;

  avatar_url: string | null;
  portfolio_url: string | null;
  linkedin_url: string | null;

  skills: ProfessionalSkillItem[];
}

export interface SkillsCatalog {
  [category: string]: {
    [subcategory: string]: string[];
  };
}

export interface SkillSuggestionItem {
  category: string;
  subcategory: string;
  skill: string;
}

export interface ProfessionalSearchSkill {
  category: string;
  subcategory: string;
  skill: string;
  skill_type: string;
  self_rating: number;
}

export interface ProfessionalSearchResult {
  user_id: string;
  full_name: string;
  primary_profession: string | null;
  profile_slug: string | null;
  avatar_url: string | null;
  city: string | null;
  distance_km: number;
  search_radius_km: number | null;
  hourly_rate: number | null;
  is_available: boolean;
  availability_note: string | null;
  skills: ProfessionalSearchSkill[];
  skills_match_count: number;
}

export interface ProfessionalSearchResponse {
  total: number;
  page: number;
  results: ProfessionalSearchResult[];
}

export interface ProfessionalProfilePublic {
  user_id: string;
  full_name: string;
  profile_slug: string;
  primary_profession: string | null;
  bio: string | null;
  hourly_rate: number | null;
  city: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
  search_radius_km: number | null;
  is_available: boolean;
  availability_note: string | null;
  avatar_url: string | null;
  portfolio_url: string | null;
  linkedin_url: string | null;
  skills: ProfessionalSkillItem[];
}
