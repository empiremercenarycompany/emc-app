export type AppRole = "player" | "dm" | "admin" | "curator" | "approver";

export type CharacterRow = {
  id: string;
  user_id: string;
  guild_id: string | null;
  squad_id: string | null;
  name: string;
  species: string | null;
  profession: string | null;
  profession_tool: string | null;
  profession_skill: string | null;
  origin_word: string | null;
  background_id?: string | null;
  background_skills?: string[] | null;
  origin_feat?: string | null;
  /** Extra origin feat for a human. Null on older rows and on other species. */
  human_feat?: string | null;
  /** Lineage, ancestry, or edge chosen at creation. Null on older rows. */
  species_option?: string | null;
  granted_skills?: string[] | null;
  granted_tools?: string[] | null;
  granted_languages?: string[] | null;
  granted_weapons?: string[] | null;
  class: string | null;
  level: number;
  rank: string;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  physical_points: number;
  constitution_points: number;
  mental_points: number;
  social_points?: number;
  free_points?: number;
  share_logs?: boolean;
  inducted_at: string | null;
  notes: string | null;
  portrait_url?: string | null;
  constitution_goal_id?: string | null;
  subclass_name?: string | null;
  subclass_features?: string | null;
  subclass_spells?: string | null;
  /** Starting increases over 8. The past's +2/+1 or three +1s, before later raises. */
  background_bonus?: Record<string, number> | null;
  /** Table card. Null until the player saves current HP, gear, or trackers. */
  play?: unknown;
  sheet?: {
    hp?: number;
    ac?: number;
    speed?: number;
    saves?: string[];
    skills?: string[];
    attacks?: string[];
    features?: string[];
    spells?: string[];
    feats?: string[];
    lineage?: string;
  } | null;
  seed_flags?: string[] | null;
  /** Set when a player replaced this character with a claimed officer. Hidden from company lists. */
  archived_at?: string | null;
  /** The player who owned this character before it was archived. */
  archived_from_user_id?: string | null;
};

export type ScoringRow = {
  time_zone: string;
  cohort_start: string;
  backfill_days: number;
  goal_backfill_days: number;
  points_per_prescribed_workout: number;
  points_per_custom_workout: number;
  points_per_lifting_session: number;
  points_per_goal: number;
  exercise_points_per_session: number;
  goal_points_per_session: number;
  session_length_days: number;
  first_adventure_sessions: number;
  point_buy_budget: number;
  point_buy_max: number;
  squad_max_size: number;
  award_requires_approval: boolean;
  log_visibility: string;
  induction_week: number;
  adventure_weeks: number;
  level_after_adventure_1: number;
  level_after_adventure_2: number;
  level_two_week: number;
  level_three_week: number;
  /** John, 2026-10-31. Default 4. Still configurable. */
  level_four_steps_required?: number;
  /** Open for John. Default 15, the buy cap. */
  con_goal_score_min?: number;
  /** Pending confirmation. False turns the five mental-goal checks off. */
  mental_goal_cmart?: boolean;
  attendance_loot: string;
  group_goal_payout: string;
  veteran_tier_start_week: number | null;
  share_lifting_default: boolean;
  weekly_point_cap?: number;
  pool_point_cap?: number;
  attendance_points?: number;
  muster_week?: number;
  posters_launch?: string | null;
  location_address?: string | null;
  price_member_cents?: number | null;
  price_nonmember_cents?: number | null;
  discord_enabled?: boolean;
  discord_auth_enabled?: boolean;
  google_auth_enabled?: boolean;
};

export type SessionWindow = {
  session_number: number;
  start_date: string;
  end_date: string;
};

export type Affordable = {
  ability: string;
  from: number;
  to: number;
  cost: number;
  pool: string;
  from_pool?: number;
  from_free?: number;
};

export type Impact = {
  kind?: string;
  log_id?: string;
  points_delta?: number;
  pool?: string | null;
  status?: string;
  growth_outcome?: string | null;
  welcome_back?: boolean;
  build_total?: number;
  replayed?: boolean;
  unspent_after?: {
    physical: number;
    constitution: number;
    mental: number;
    social?: number;
    free?: number;
  };
  affordable_increases?: Affordable[];
  scores?: Record<string, number>;
  objective_progress?: {
    objective_id?: string;
    current_value?: number;
    target_value?: number | null;
  } | null;
  /** Workouts logged in the current company week, after a Train log. */
  week_workouts?: number;
  /** Player line that the week's Goals and Friday check-in picked up the log. */
  goal_note?: string;
};

export type ActionResult =
  | { error: string }
  | { impact: Impact }
  | { ok: true; saved?: { title: string; squadId: string | null }; note?: string };

export type Viewer = {
  configured: boolean;
  userId: string | null;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  role: AppRole | null;
  guildId: string | null;
  canApproveLore: boolean;
  rank: string | null;
  character: CharacterRow | null;
  config: ScoringRow | null;
  today: string | null;
  session: SessionWindow | null;
  week: number | null;
  beginner: boolean;
  firstVisit: boolean;
  lastSeenAt: string | null;
  intake: {
    dnd: string;
    gym: string;
    goals: string[];
    timeslotId: string | null;
    reminders: boolean;
    phone: string | null;
    speciesIdea: string | null;
    classIdea: string | null;
    fitnessExperience: string | null;
    backstoryIdea: string | null;
    ageBand: string | null;
    teenWaitlist: boolean;
    gymMember: "current" | "former" | "not_yet" | null;
    membershipNumber: string | null;
    membershipVerified: boolean;
    checkoutPlan: "member" | "standard" | null;
    signupSrc: string | null;
    tableStartsOn: string | null;
    tableRequest: string | null;
    preferredSquadId: string | null;
    anyOpenTable: boolean;
    withFriend: boolean;
    friendName: string | null;
    heldChoice: "first" | "second" | "waitlist" | null;
    secondTimeslotId: string | null;
    secondStartsOn: string | null;
  } | null;
};

/** Matches public.is_dm(): the dm role only. */
export function isDm(role: AppRole | null): boolean {
  return role === "dm";
}

/** Table screen and the new glossary tables. Curators are not included. */
export function isDmOrAdmin(role: AppRole | null): boolean {
  return role === "dm" || role === "admin";
}

export function isStaff(role: AppRole | null): boolean {
  return role === "dm" || role === "admin" || role === "curator";
}

export function isLogApprover(role: AppRole | null): boolean {
  return isStaff(role) || role === "approver";
}

export function isLibraryEditor(role: AppRole | null): boolean {
  return role === "admin" || role === "curator";
}
