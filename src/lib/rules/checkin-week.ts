import { isWeekend, mondayOf } from "./showed-up";

export const CHECKIN_WEEKDAY_LEDE =
  "Friday check-in. About a minute. Nobody grades you. It helps your coach support your goals. This week closes Friday at 11:59 PM.";

export const CHECKIN_WEEKEND_CLOSED =
  "This week's check-in closed Friday at 11:59 PM. That's fine. Tell your coach at the table. The next one opens Monday.";

export const CHECKIN_TITLE = "Friday check-in";

export function checkinIsClosed(today: string, staff: boolean): boolean {
  return !staff && isWeekend(today);
}

export function checkinWeekToFile(today: string): string {
  return mondayOf(today);
}

/** A skipped area is not applicable and counts as met. Nobody is marked down for an empty area. */
export function areaCountsAsMet(met: boolean, notApplicable: boolean): boolean {
  return met || notApplicable;
}
