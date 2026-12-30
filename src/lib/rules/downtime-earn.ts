/**
 * Downtime earn rules. Portable: no app imports.
 * A counted goal log is an Intelligence or Wisdom log whose goal has all five checks, or a Charisma log.
 * The week is the Monday of that company date. Nothing before 2027-01-01 earns.
 */

export const DOWNTIME_EARN_START = "2027-01-01";

export type DowntimeEarnConfig = {
  perSession: number;
  perLog: number;
  logWeekCap: number;
};

export type EarnLog = {
  id: string;
  date: string;
  category: string;
  pending?: boolean;
  /** Intelligence and Wisdom logs count only when the goal has all five checks. */
  checksComplete?: boolean;
};

export type EarnAttendance = {
  id: string;
  date: string;
  pending?: boolean;
};

export function mondayOfCompanyDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay();
  const delta = weekday === 0 ? -6 : 1 - weekday;
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function qualifyingMentalOrSocial(log: EarnLog): boolean {
  if (log.pending) return false;
  if (log.date < DOWNTIME_EARN_START) return false;
  if (log.category === "charisma") return true;
  if (log.category === "intelligence" || log.category === "wisdom") return log.checksComplete !== false;
  return false;
}

export function downtimeFromAttendance(rows: EarnAttendance[], config: DowntimeEarnConfig): number {
  if (config.perSession <= 0) return 0;
  return rows.filter((row) => !row.pending && row.date >= DOWNTIME_EARN_START).length * config.perSession;
}

export function downtimeFromLogs(logs: EarnLog[], config: DowntimeEarnConfig): number {
  if (config.perLog <= 0 || config.logWeekCap <= 0) return 0;
  const used = new Map<string, number>();
  let earned = 0;
  const ordered = [...logs].filter(qualifyingMentalOrSocial).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  for (const log of ordered) {
    const week = mondayOfCompanyDate(log.date);
    const count = used.get(week) ?? 0;
    if (count >= config.logWeekCap) continue;
    used.set(week, count + 1);
    earned += config.perLog;
  }
  return earned;
}
