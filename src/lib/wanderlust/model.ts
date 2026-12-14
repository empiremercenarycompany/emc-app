import { isUuid, zonedTimeToUtc } from "@/lib/wanderlust/time";

export type ClaimDenial = "missing" | "closed" | "started" | "already" | "age" | "full";

/**
 * Seat count for one table.
 * Same floor as seatsLeftFromPlaced in the Company Saturday hall:
 * taken seats are dropped below zero, and the result never goes negative.
 * Capacity is per table here. The Company helper always uses 6.
 */
export function seatsLeft(capacity: number, taken: number): number {
  const cap = Number.isFinite(capacity) ? Math.max(0, Math.floor(capacity)) : 0;
  const used = Number.isFinite(taken) ? Math.max(0, Math.floor(taken)) : 0;
  return Math.max(0, cap - used);
}

export function seatsLeftLine(open: number): string {
  if (open <= 0) return "No seats left";
  if (open === 1) return "1 seat left";
  return `${open} seats left`;
}

export type TableStatus = "scheduled" | "cancelled";

export type WanderlustTable = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  capacity: number;
  status: TableStatus;
  /** Opaque seat holders. Sample holds are not accounts. Never render these. */
  claimedBy: readonly string[];
};

export type PublicTable = {
  id: string;
  title: string;
  date: string;
  time: string;
  seatsLeft: number;
  seatsLine: string;
  viewerHolds: boolean;
};

export type TablePhase = "upcoming" | "started" | "cancelled" | "full";

const SAMPLE_KEY = "sample";

export function heldKeys(tableId: string, held: number): string[] {
  const count = Number.isFinite(held) ? Math.max(0, Math.floor(held)) : 0;
  return Array.from({ length: count }, (_, index) => `held:${tableId}:${index}`);
}

export function isSampleKey(userKey: string): boolean {
  return userKey === SAMPLE_KEY;
}

export function isViewerKey(userKey: string): boolean {
  return isSampleKey(userKey) || isUuid(userKey);
}

export function assessClaim(input: {
  table: WanderlustTable | null;
  userKey: string;
  ageConfirmed: boolean;
  now: Date;
}): { ok: true; seatsLeft: number } | { ok: false; reason: ClaimDenial } {
  const table = input.table;
  if (!table) return { ok: false, reason: "missing" };
  if (table.status !== "scheduled") return { ok: false, reason: "closed" };
  if (new Date(table.startsAt).getTime() <= input.now.getTime()) return { ok: false, reason: "started" };
  if (table.claimedBy.includes(input.userKey)) return { ok: false, reason: "already" };
  if (!input.ageConfirmed) return { ok: false, reason: "age" };
  const open = seatsLeft(table.capacity, table.claimedBy.length);
  if (open <= 0) return { ok: false, reason: "full" };
  return { ok: true, seatsLeft: open - 1 };
}

export function withClaim(table: WanderlustTable, userKey: string): WanderlustTable {
  if (table.claimedBy.includes(userKey)) return table;
  return { ...table, claimedBy: [...table.claimedBy, userKey] };
}

export function withoutClaim(table: WanderlustTable, userKey: string): WanderlustTable {
  if (!table.claimedBy.includes(userKey)) return table;
  return { ...table, claimedBy: table.claimedBy.filter((key) => key !== userKey) };
}

export function assessRelease(input: {
  table: WanderlustTable | null;
  userKey: string;
}): { ok: true } | { ok: false; reason: "missing" | "not_yours" } {
  if (!input.table) return { ok: false, reason: "missing" };
  if (!input.table.claimedBy.includes(input.userKey)) return { ok: false, reason: "not_yours" };
  return { ok: true };
}

export function isUpcoming(table: Pick<WanderlustTable, "status" | "startsAt">, now: Date): boolean {
  return table.status === "scheduled" && new Date(table.startsAt).getTime() > now.getTime();
}

export function tablePhase(table: WanderlustTable, now: Date): TablePhase {
  if (table.status === "cancelled") return "cancelled";
  if (new Date(table.startsAt).getTime() <= now.getTime()) return "started";
  if (seatsLeft(table.capacity, table.claimedBy.length) <= 0) return "full";
  return "upcoming";
}

/** Tables this person holds a seat on, including a cancelled or started table. */
export function tablesHeldBy(tables: readonly WanderlustTable[], viewerKey: string | null): WanderlustTable[] {
  if (!viewerKey) return [];
  return tables
    .filter((table) => table.claimedBy.includes(viewerKey))
    .slice()
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id));
}

export function publicTables(
  tables: readonly WanderlustTable[],
  now: Date,
  viewerKey: string | null,
  formatWhen: (startsAt: string, endsAt: string) => { date: string; time: string },
): PublicTable[] {
  return tables
    .filter((table) => isUpcoming(table, now))
    .slice()
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((table) => {
      const open = seatsLeft(table.capacity, table.claimedBy.length);
      const when = formatWhen(table.startsAt, table.endsAt);
      return {
        id: table.id,
        title: table.title,
        date: when.date,
        time: when.time,
        seatsLeft: open,
        seatsLine: seatsLeftLine(open),
        viewerHolds: Boolean(viewerKey && table.claimedBy.includes(viewerKey)),
      };
    });
}

export type NewTableInput = {
  title: string;
  date: string;
  start: string;
  end: string;
  capacity: string;
};

export type NewTableFailure = "title" | "capacity" | "when" | "future";

export function assessNewTable(
  input: NewTableInput,
  now: Date,
  id: string,
): { ok: true; table: WanderlustTable } | { ok: false; reason: NewTableFailure } {
  const title = input.title.trim().replace(/\s+/g, " ");
  if (!title || title.length > 80) return { ok: false, reason: "title" };
  const capacity = Number(input.capacity);
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 12) return { ok: false, reason: "capacity" };
  const starts = zonedTimeToUtc(input.date, input.start);
  const ends = zonedTimeToUtc(input.date, input.end);
  if (!starts || !ends || ends.getTime() <= starts.getTime()) return { ok: false, reason: "when" };
  if (starts.getTime() <= now.getTime()) return { ok: false, reason: "future" };
  return {
    ok: true,
    table: {
      id,
      title,
      startsAt: starts.toISOString(),
      endsAt: ends.toISOString(),
      capacity,
      status: "scheduled",
      claimedBy: [],
    },
  };
}
