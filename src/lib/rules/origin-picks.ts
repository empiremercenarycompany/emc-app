import { GREW_UP_LANGUAGES } from "./grew-up";

/** Common, plus two more from the standard list. */
export const STANDARD_LANGUAGES: { id: string; label: string }[] = GREW_UP_LANGUAGES.filter(([id]) => id !== "common").map(
  ([id, label]) => ({ id, label }),
);

export const FIGHTER_SKILL_IDS = [
  "acrobatics",
  "animal_handling",
  "athletics",
  "history",
  "insight",
  "intimidation",
  "persuasion",
  "perception",
  "survival",
] as const;

export function takeTwo(current: string[], id: string, allowed: readonly string[]): string[] {
  if (!allowed.includes(id)) return current;
  if (current.includes(id)) return current.filter((item) => item !== id);
  return [...current, id].slice(-2);
}
