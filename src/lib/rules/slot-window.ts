import { COMPANY_ZONE, calendarDate, formatDate } from "./dates";

const TABLE_SLOTS = ["morning", "afternoon", "evening"] as const;
type TableSlotId = (typeof TABLE_SLOTS)[number];

/** Saturday table clocks in America/Denver. Morning is 8 AM to 11 AM. Evening is 7 PM to 10 PM. */
export const SLOT_CLOCK: Record<TableSlotId, { startHour: number; endHour: number }> = {
  morning: { startHour: 8, endHour: 11 },
  afternoon: { startHour: 13, endHour: 16 },
  evening: { startHour: 19, endHour: 22 },
};

const FIRST_UPCOMING_SATURDAY = "2027-01-02";

function denverParts(instant: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: COMPANY_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const read = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
    second: read("second"),
  };
}

/**
 * Instant for a company-clock time on a YYYY-MM-DD day.
 * America/Denver, including the March DST change.
 */
export function companyClockInstant(day: string, hour: number, minute = 0): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) throw new Error(`Expected a YYYY-MM-DD date, received ${day}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const wanted = Date.UTC(year, month - 1, date, hour, minute, 0);
  let utc = wanted;
  for (let step = 0; step < 4; step += 1) {
    const shown = denverParts(new Date(utc));
    const shownUtc = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute, shown.second);
    const delta = wanted - shownUtc;
    if (delta === 0) return new Date(utc);
    utc += delta;
  }
  return new Date(utc);
}

export function slotStartInstant(day: string, slot: TableSlotId): Date {
  return companyClockInstant(day, SLOT_CLOCK[slot].startHour);
}

export function slotEndInstant(day: string, slot: TableSlotId): Date {
  return companyClockInstant(day, SLOT_CLOCK[slot].endHour);
}

/** Company Saturday for an instant. Evening 7 PM and 10 PM stay on that Saturday after UTC rolls to Sunday. */
export function companySessionDay(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  // Date-only rows stored as midnight without a zone stay on that calendar day.
  if (/^\d{4}-\d{2}-\d{2}T00:00:00/.test(raw) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw)) {
    return raw.slice(0, 10);
  }
  const instant = new Date(raw);
  if (Number.isNaN(instant.getTime())) {
    const day = raw.slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
  }
  return formatDate(calendarDate(instant, COMPANY_ZONE));
}

export function slotIdFromCompanyHour(hour: number): TableSlotId | null {
  if (!Number.isFinite(hour)) return null;
  for (const slot of TABLE_SLOTS) {
    const clock = SLOT_CLOCK[slot];
    if (hour >= clock.startHour && hour < clock.endHour) return slot;
  }
  if (hour === SLOT_CLOCK.morning.endHour) return "morning";
  if (hour === SLOT_CLOCK.evening.endHour) return "evening";
  return null;
}

export function slotIdForInstant(iso: string): TableSlotId | null {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return null;
  return slotIdFromCompanyHour(denverParts(instant).hour);
}

/** Table check-in stays open through the Saturday company date, including 10 PM Denver. */
export function tableCheckinOpen(sessionDate: string | null | undefined, now: Date = new Date()): boolean {
  const sessionDay = companySessionDay(sessionDate);
  if (!sessionDay) return false;
  return sessionDay === formatDate(calendarDate(now, COMPANY_ZONE));
}

export function isUpcomingSaturdaySession(sessionDate: string | null | undefined): boolean {
  const day = companySessionDay(sessionDate);
  return Boolean(day && day >= FIRST_UPCOMING_SATURDAY);
}
