/** Award pace. Change the numbers here. Future awards only. Nothing recomputes what was already earned.
 * The same numbers are written to scoring_config in 20261210100000_launch_gate_and_cohort.sql.
 */

export const ATTENDANCE_GROWTH = 2;
/** @deprecated Use ATTENDANCE_GROWTH. Kept so older imports keep compiling. */
export const SESSION_FREE_POINTS = ATTENDANCE_GROWTH;
export const WEEKLY_CAP = 4;
export const PER_POOL_WEEKLY_CAP = 2;
export const CATCHUP_START_WEEK = 8;
export const CATCHUP_BONUS = 1;
export const CATCHUP_WEEKLY_CAP = WEEKLY_CAP + CATCHUP_BONUS;
export const CATCHUP_PER_POOL_CAP = PER_POOL_WEEKLY_CAP + CATCHUP_BONUS;
export const AWARD_WINDOW_DAYS = 21;
export const GROWTH_LAUNCH_DATE = "2027-01-01";
export const DEDICATION_DATE = "2027-01-01";
export const DEDICATION_LOG_BY = "2027-01-03";
export const CHECKIN_COMPLETION_GROWTH = 0;
export const COHORT_START = "2027-01-02";
export const TARGET_TOTAL = 27;
export const COHORT_WEEKS = 16;

/** Pools: workouts (Strength or Dexterity), Constitution, mental (Intelligence or Wisdom), Charisma. */
export const PACE_POOLS = ["physical", "constitution", "mental", "social"] as const;

/** Whole-number pace line for a company week. Week 8 is 13. Week 16 is 27. */
export function paceTarget(week: number): number {
  if (week < 1) return 0;
  return Math.floor((TARGET_TOTAL * week) / COHORT_WEEKS);
}

/**
 * Schedule sentence for a signed-in player. Signed-out visitors get null
 * so the weekly Growth numbers stay off public pages. Caps themselves are unchanged.
 */
export function weeklyCapNotice(signedIn: boolean): string | null {
  if (!signedIn) return null;
  return `Each week, ${WEEKLY_CAP} can count, and ${PER_POOL_WEEKLY_CAP} from one kind of work. From week ${CATCHUP_START_WEEK}, someone behind pace can count ${CATCHUP_WEEKLY_CAP}, and ${CATCHUP_PER_POOL_CAP} from one kind. A session you attend counts as ${SESSION_FREE_POINTS} outside that.`;
}

export function allowanceFor(week: number | null, earned: number): {
  weeklyCap: number;
  poolCap: number;
  behind: boolean;
  target: number | null;
} {
  if (week == null || week < 1) {
    return { weeklyCap: WEEKLY_CAP, poolCap: PER_POOL_WEEKLY_CAP, behind: false, target: null };
  }
  const target = paceTarget(week);
  const behind = week >= CATCHUP_START_WEEK && earned < target;
  return {
    weeklyCap: behind ? WEEKLY_CAP + CATCHUP_BONUS : WEEKLY_CAP,
    poolCap: behind ? PER_POOL_WEEKLY_CAP + CATCHUP_BONUS : PER_POOL_WEEKLY_CAP,
    behind,
    target,
  };
}
