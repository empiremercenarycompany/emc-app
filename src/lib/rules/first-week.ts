import { addDays } from "@/lib/rules/showed-up";

/** Player table start wins over the company cohort start, so Jan 9 recruits keep the first week. */
export function playerCohortStart(input: {
  tableStartsOn?: string | null;
  squadStartsOn?: string | null;
  companyStart?: string | null;
}): string {
  const table = (input.tableStartsOn ?? "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(table)) return table;
  const squad = (input.squadStartsOn ?? "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(squad)) return squad;
  const company = (input.companyStart ?? "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(company)) return company;
  return "2027-01-02";
}

export function firstWeekVisible(input: {
  today: string;
  createdOn: string;
  cohortStart: string;
  goalSet: boolean;
  workLogged: boolean;
  checkinFiled: boolean;
}): boolean {
  if (input.goalSet && input.workLogged && input.checkinFiled) return false;
  const anchor = input.createdOn > input.cohortStart ? input.createdOn : input.cohortStart;
  return input.today <= addDays(anchor, 7);
}

/** True only when the prior company week has no workout log. */
export function missedLastWeek(input: { today: string; lastLogDate: string | null; weekStart: string }): boolean {
  const prevWeekStart = addDays(input.weekStart, -7);
  if (!input.lastLogDate) return true;
  return input.lastLogDate < prevWeekStart;
}
