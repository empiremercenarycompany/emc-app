export type ClockState = {
  plannedStartMinutes: number | null;
  actualStartMs: number | null;
  pausedAtMs: number | null;
  pausedMs: number;
  running: boolean;
};

export type Pace = "ahead" | "behind" | "on-pace" | "unknown";

export function parseClockMinutes(label: string | null | undefined): number | null {
  if (!label) return null;
  const match = label.trim().match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const ap = match[3]?.toUpperCase();
  if (ap === "PM" && hour < 12) hour += 12;
  if (ap === "AM" && hour === 12) hour = 0;
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return hour * 60 + minute;
}

export function parseElapsedRange(text: string): { start: number | null; end: number | null; issue: string | null } {
  const match = text.match(/\((\d+):(\d+)\s*[–-]\s*(\d+):(\d+)(?:\s*elapsed)?\)/i);
  if (!match) {
    if (/\blast\s+\d+/i.test(text) || /about/i.test(text)) {
      return { start: null, end: null, issue: "Timing is approximate or incomplete. The source text is kept." };
    }
    return { start: null, end: null, issue: text.match(/\d+:\d+/) ? "Timing could not be parsed." : null };
  }
  const start = Number(match[1]) * 60 + Number(match[2]);
  const end = Number(match[3]) * 60 + Number(match[4]);
  if (end < start) return { start, end, issue: "Elapsed range ends before it starts." };
  return { start, end, issue: null };
}

export function shiftClockLabel(label: string | null, plannedStart: number | null, actualStart: number | null): string | null {
  if (!label || plannedStart == null || actualStart == null) return label;
  const minutes = parseClockMinutes(label);
  if (minutes == null) return label;
  return formatClock(minutes + (actualStart - plannedStart));
}

export function formatClock(total: number): string {
  const wrapped = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  const hour24 = Math.floor(wrapped / 60);
  const minute = wrapped % 60;
  const ap = hour24 >= 12 ? "PM" : "AM";
  const hour = hour24 % 12 || 12;
  return `${hour}:${String(minute).padStart(2, "0")} ${ap}`;
}

export function elapsedPlayMinutes(state: ClockState, nowMs: number): number | null {
  if (!state.actualStartMs) return null;
  const end = state.running ? nowMs : (state.pausedAtMs ?? nowMs);
  return Math.max(0, Math.floor((end - state.actualStartMs - state.pausedMs) / 60000));
}

export function paceForScene(
  elapsed: number | null,
  scene: { elapsedStart: number | null; elapsedEnd: number | null; plannedMinutes: number | null },
): Pace {
  if (elapsed == null) return "unknown";
  const start = scene.elapsedStart;
  const end = scene.elapsedEnd ?? (start != null && scene.plannedMinutes != null ? start + scene.plannedMinutes : null);
  if (start == null || end == null) return "unknown";
  if (elapsed < start) return "ahead";
  if (elapsed > end) return "behind";
  return "on-pace";
}

export function actualStartMinutes(actualStartMs: number, timeZone = "America/Denver"): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(actualStartMs));
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  return hour * 60 + minute;
}
