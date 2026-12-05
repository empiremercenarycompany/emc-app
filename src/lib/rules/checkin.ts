import { abilityModifier } from "./modifiers";
import { isToughFeat } from "./pending-names";

/** The workouts card. 0 is one session or none, 1 is two, 2 is three or more. */
export function workoutMark(workouts: number): 0 | 1 | 2 {
  if (workouts <= 1) return 0;
  if (workouts === 2) return 1;
  return 2;
}

/** Stored workout count for a tapped mark, so the week score stays the same rule. */
export function workoutsForMark(mark: 0 | 1 | 2): number {
  if (mark === 0) return 0;
  if (mark === 1) return 2;
  return 3;
}

/** Weekly compliance score. Max is 2. A workout count of 0 or 1 scores 0. */
export function checkinScore(input: {
  workouts: number;
  wis: boolean;
  int: boolean;
  cha: boolean;
}): number {
  if (input.workouts <= 1) return 0;
  let misses = input.workouts === 2 ? 1 : 0;
  if (!input.wis) misses += 1;
  if (!input.int) misses += 1;
  if (!input.cha) misses += 1;
  return Math.max(0, 2 - misses);
}

/** Level 0 hit points start here, then add the Constitution modifier and the named bonuses. */
export const LEVEL0_HP_BASE = 6;

/** earned / (2 × roster × weeks). Null when the denominator is 0. */
export function complianceRatio(earned: number, roster: number, weeks: number): number | null {
  const denominator = 2 * roster * weeks;
  if (denominator <= 0) return null;
  return earned / denominator;
}

export function preInductionHp(input: {
  constitution: number;
  species: string | null;
  originWord: string | null;
  /** Background origin feat. Tough here adds the same bonus as a human's Tough pick, once. */
  originFeat?: string | null;
  /** Human Level 0 feat. Null on older rows and on other species. */
  humanFeat?: string | null;
  base?: number;
  toughBonus?: number;
  dwarfBonus?: number;
}): number {
  const base = input.base ?? LEVEL0_HP_BASE;
  const modifier = abilityModifier(input.constitution);
  let extra = 0;
  // Tough is the stored feat id. A background grant and a human pick each qualify, and the bonus is added once.
  const tough = [input.originWord, input.originFeat, input.humanFeat].some((feat) => isToughFeat(feat));
  if (tough) extra += input.toughBonus ?? 2;
  if ((input.species ?? "").toLowerCase() === "dwarf") extra += input.dwarfBonus ?? 1;
  return base + modifier + extra;
}
