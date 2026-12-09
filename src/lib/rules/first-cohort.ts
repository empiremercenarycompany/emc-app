/** The First Cohort is only for people signing up for the first time. */
export const FIRST_COHORT_HELP =
  "The First Cohort is for new recruits signing up for the first time. Established players are in their 2nd or 3rd cohort and are not added here.";

export function isFirstTimeRecruit(input: {
  level: number | null;
  className: string | null;
  inductedAt: string | null;
  email: string | null;
}): boolean {
  if ((input.email ?? "").toLowerCase().endsWith("@example.test")) return false;
  if (input.inductedAt) return false;
  if ((input.className ?? "").trim()) return false;
  if ((input.level ?? 1) > 1) return false;
  return true;
}
