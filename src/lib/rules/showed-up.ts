/** Weeks Showed Up. A week counts once and never drops off.
 * Placeholder definition: John may want it narrower.
 * A Monday-to-Sunday week counts when, on or after the launch date, the player
 * filed a check-in, logged a workout, logged a goal, or was marked present.
 */

export type ShowedUpKind = "workout" | "goal" | "checkin" | "attendance";

export type ShowedUpEvent = {
  /** Civil date, YYYY-MM-DD. For a check-in this is the Monday the row is keyed to. */
  date: string;
  kind: ShowedUpKind;
};

function civil(iso: string): Date {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(isoDate: string, days: number): string {
  const date = civil(isoDate);
  date.setUTCDate(date.getUTCDate() + days);
  return iso(date);
}

/** Monday of the civil week, Monday = 1. */
export function mondayOf(isoDate: string): string {
  const date = civil(isoDate);
  const day = date.getUTCDay();
  const isoDow = day === 0 ? 7 : day;
  date.setUTCDate(date.getUTCDate() - (isoDow - 1));
  return iso(date);
}

export function isWeekend(isoDate: string): boolean {
  const day = civil(isoDate).getUTCDay();
  return day === 0 || day === 6;
}

function weekCounts(event: ShowedUpEvent, launchDate: string): string | null {
  if (event.kind === "checkin") {
    const monday = mondayOf(event.date);
    if (addDays(monday, 6) < launchDate) return null;
    return monday;
  }
  if (event.date.slice(0, 10) < launchDate) return null;
  return mondayOf(event.date);
}

export function weeksShowedUp(events: ShowedUpEvent[], launchDate: string): number {
  const weeks = new Set<string>();
  for (const event of events) {
    const monday = weekCounts(event, launchDate);
    if (monday) weeks.add(monday);
  }
  return weeks.size;
}

export function weeksShowedUpLabel(count: number): string {
  return count === 1 ? "1 week showing up." : `${count} weeks showing up.`;
}

/** Days in the last 7, including today, with a workout or a goal. Not a streak. */
export function recentShowUpDays(events: ShowedUpEvent[], today: string, launchDate: string): number {
  const start = addDays(today, -6);
  const days = new Set<string>();
  for (const event of events) {
    if (event.kind !== "workout" && event.kind !== "goal") continue;
    const day = event.date.slice(0, 10);
    if (day < launchDate || day < start || day > today) continue;
    days.add(day);
  }
  return days.size;
}

/**
 * A miss is one or more complete Monday weeks after launch, after the first
 * activity, with nothing logged. The log that follows that gap is a welcome back.
 */
export function returningAfterMiss(events: ShowedUpEvent[], eventDate: string, launchDate: string): boolean {
  const thisWeek = mondayOf(eventDate);
  const weeks = new Set<string>();
  for (const event of events) {
    const monday = weekCounts(event, launchDate);
    if (monday) weeks.add(monday);
  }
  weeks.add(thisWeek);
  const ordered = [...weeks].sort();
  const first = ordered[0];
  if (!first || thisWeek <= first) return false;
  let cursor = addDays(first, 7);
  while (cursor < thisWeek) {
    if (!weeks.has(cursor)) return true;
    cursor = addDays(cursor, 7);
  }
  return false;
}
