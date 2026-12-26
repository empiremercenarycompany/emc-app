/** Answers stored on `weekly_checkins`. Notes stay in the database and never go to Discord. */
export type WeeklyCheckinAnswers = {
  workouts: number;
  wis: boolean;
  int_mark: boolean;
  cha: boolean;
  wis_na: boolean;
  int_na: boolean;
  cha_na: boolean;
  note: string | null;
  injury_sub: boolean;
  bonus_count: number;
  bonus_activities: string | null;
};

function flag(value: unknown): boolean {
  return value === true || value === "on" || value === "true";
}

function storedNote(value: unknown): string | null {
  const text = String(value ?? "").trim();
  return text ? text : null;
}

function storedBonus(value: unknown): string | null {
  const text = String(value ?? "").trim();
  return text ? text : null;
}

/** Same normalization `submit_weekly_checkin` writes, so a resubmit can be compared. */
export function weeklyCheckinAnswersFromForm(formData: FormData): WeeklyCheckinAnswers {
  const wisNa = flag(formData.get("wis_na"));
  const intNa = flag(formData.get("int_na"));
  const chaNa = flag(formData.get("cha_na"));
  return {
    workouts: Number(formData.get("workouts") ?? 0) || 0,
    wis: flag(formData.get("wis")) && !wisNa,
    int_mark: flag(formData.get("int_mark")) && !intNa,
    cha: flag(formData.get("cha")) && !chaNa,
    wis_na: wisNa,
    int_na: intNa,
    cha_na: chaNa,
    note: storedNote(formData.get("note")),
    injury_sub: flag(formData.get("injury_sub")),
    bonus_count: 0,
    bonus_activities: null,
  };
}

export function weeklyCheckinAnswersFromRow(row: Partial<WeeklyCheckinAnswers> | null | undefined): WeeklyCheckinAnswers | null {
  if (!row) return null;
  return {
    workouts: Number(row.workouts ?? 0) || 0,
    wis: Boolean(row.wis),
    int_mark: Boolean(row.int_mark),
    cha: Boolean(row.cha),
    wis_na: Boolean(row.wis_na),
    int_na: Boolean(row.int_na),
    cha_na: Boolean(row.cha_na),
    note: storedNote(row.note),
    injury_sub: Boolean(row.injury_sub),
    bonus_count: Number(row.bonus_count ?? 0) || 0,
    bonus_activities: storedBonus(row.bonus_activities),
  };
}

/** True when this week was already filed with the same answers. */
export function weeklyCheckinUnchanged(
  existing: Partial<WeeklyCheckinAnswers> | null | undefined,
  next: WeeklyCheckinAnswers,
): boolean {
  const previous = weeklyCheckinAnswersFromRow(existing);
  if (!previous) return false;
  return (
    previous.workouts === next.workouts &&
    previous.wis === next.wis &&
    previous.int_mark === next.int_mark &&
    previous.cha === next.cha &&
    previous.wis_na === next.wis_na &&
    previous.int_na === next.int_na &&
    previous.cha_na === next.cha_na &&
    previous.note === next.note &&
    previous.injury_sub === next.injury_sub &&
    previous.bonus_count === next.bonus_count &&
    previous.bonus_activities === next.bonus_activities
  );
}

/** Submit stays locked while the save is in flight and after a successful file. */
export function checkinSubmitLocked(input: { pending: boolean; filed: boolean }): boolean {
  return input.pending || input.filed;
}
