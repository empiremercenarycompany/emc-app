import { COMPANY_ZONE } from "./dates";
import { displaySlot } from "./intake";
import { slotIdForInstant } from "./slot-window";

const SLOT_LABEL: Record<string, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
};

/** Morning, afternoon, or evening from a clock hour in company time. */
export function dayPartFromHour(hour: number): "Morning" | "Afternoon" | "Evening" | null {
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return null;
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}

/** Slot id from a stored instant, using the company clock. */
export function slotIdFromScheduledAt(iso: string): "morning" | "afternoon" | "evening" | null {
  return slotIdForInstant(iso);
}

function hourInCompanyZone(iso: string): number | null {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return null;
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: COMPANY_ZONE }).format(instant),
  );
  return Number.isFinite(hour) ? hour : null;
}

function clockLabel(iso: string): string | null {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: COMPANY_ZONE,
  }).format(instant);
}

/**
 * Start time for a table row. Prefer a real clock time, then a squad slot,
 * then a morning/afternoon/evening label from the stored instant.
 */
export function sessionStartLabel(input: {
  scheduledAt?: string | null;
  timeslotId?: string | null;
  timeslotLabel?: string | null;
}): string | null {
  const slotId = (input.timeslotId ?? "").trim().toLowerCase();
  if (slotId && SLOT_LABEL[slotId]) {
    const spoken = input.timeslotLabel ? displaySlot(input.timeslotLabel) : SLOT_LABEL[slotId];
    return spoken;
  }
  const scheduled = (input.scheduledAt ?? "").trim();
  if (!scheduled) return null;
  const hour = hourInCompanyZone(scheduled);
  if (hour == null) return null;
  // Date-only rows land at midnight. Those need a slot label, not 12:00 AM.
  if (hour === 0 && /T00:00:00/.test(scheduled)) return dayPartFromHour(hour);
  const clock = clockLabel(scheduled);
  const part = dayPartFromHour(hour);
  if (clock && part) return `${clock} · ${part}`;
  return clock ?? part;
}
