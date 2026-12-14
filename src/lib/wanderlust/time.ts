/** Display zone for the draft. Whether Wanderlust keeps this zone is an open question. */
export const WANDERLUST_ZONE = "America/Denver";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): number {
  return Number(parts.find((item) => item.type === type)?.value);
}

/** Minutes east of UTC for an instant in an IANA zone. */
export function zoneOffsetMinutes(instant: Date, zone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  let hour = part(parts, "hour");
  if (hour === 24) hour = 0;
  const asUtc = Date.UTC(part(parts, "year"), part(parts, "month") - 1, part(parts, "day"), hour, part(parts, "minute"), part(parts, "second"));
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

/** Wall-clock date and time in a zone, as a UTC instant. */
export function zonedTimeToUtc(date: string, time: string, zone: string = WANDERLUST_ZONE): Date | null {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const clock = /^(\d{2}):(\d{2})$/.exec(time);
  if (!day || !clock) return null;
  const year = Number(day[1]);
  const month = Number(day[2]);
  const dateNum = Number(day[3]);
  const hour = Number(clock[1]);
  const minute = Number(clock[2]);
  if (month < 1 || month > 12 || dateNum < 1 || dateNum > 31 || hour > 23 || minute > 59) return null;
  const guess = new Date(Date.UTC(year, month - 1, dateNum, hour, minute, 0));
  const first = new Date(guess.getTime() - zoneOffsetMinutes(guess, zone) * 60_000);
  return new Date(guess.getTime() - zoneOffsetMinutes(first, zone) * 60_000);
}

export function formatTableWhen(
  startsAt: string,
  endsAt: string,
  zone: string = WANDERLUST_ZONE,
): { date: string; time: string } {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const date = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(start);
  const clock = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hour: "numeric",
    minute: "2-digit",
  });
  return { date, time: `${clock.format(start)} to ${clock.format(end)}` };
}
