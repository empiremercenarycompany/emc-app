import { heldKeys, type WanderlustTable } from "@/lib/wanderlust/model";

/** Sample tables. Counts only. No accounts and no names. */
export type FixtureTable = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  capacity: number;
  status: "scheduled" | "cancelled";
  /** Seats already held in the sample, with no account attached. */
  held: number;
};

export const WANDERLUST_FIXTURES: readonly FixtureTable[] = [
  {
    id: "00000000-0000-4000-8000-0000000000a1",
    title: "Placeholder table A",
    startsAt: "2027-01-09T16:00:00.000Z",
    endsAt: "2027-01-09T19:00:00.000Z",
    capacity: 5,
    status: "scheduled",
    held: 2,
  },
  {
    id: "00000000-0000-4000-8000-0000000000a2",
    title: "Placeholder table B",
    startsAt: "2027-01-09T21:00:00.000Z",
    endsAt: "2027-01-10T00:00:00.000Z",
    capacity: 4,
    status: "scheduled",
    held: 3,
  },
  {
    id: "00000000-0000-4000-8000-0000000000a3",
    title: "Placeholder table C",
    startsAt: "2027-01-17T01:00:00.000Z",
    endsAt: "2027-01-17T04:00:00.000Z",
    capacity: 6,
    status: "scheduled",
    held: 6,
  },
  {
    id: "00000000-0000-4000-8000-0000000000a4",
    title: "Placeholder table D",
    startsAt: "2027-01-23T16:00:00.000Z",
    endsAt: "2027-01-23T19:00:00.000Z",
    capacity: 5,
    status: "cancelled",
    held: 0,
  },
  {
    id: "00000000-0000-4000-8000-0000000000a5",
    title: "Placeholder table E",
    startsAt: "2026-12-05T16:00:00.000Z",
    endsAt: "2026-12-05T19:00:00.000Z",
    capacity: 5,
    status: "scheduled",
    held: 1,
  },
] as const;

export type MockClaim = { tableId: string; userKey: string };

export type MockState = {
  claims: MockClaim[];
  added: FixtureTable[];
  cancelledIds: string[];
};

export const EMPTY_MOCK: MockState = { claims: [], added: [], cancelledIds: [] };

const MAX_ADDED = 20;

export function parseMockState(raw: string | undefined): MockState {
  if (!raw) return EMPTY_MOCK;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return EMPTY_MOCK;
    const record = parsed as { claims?: unknown; added?: unknown; cancelledIds?: unknown };
    const claims = Array.isArray(record.claims)
      ? record.claims.flatMap((item) => {
          if (!item || typeof item !== "object") return [];
          const row = item as { tableId?: unknown; userKey?: unknown };
          if (typeof row.tableId !== "string" || typeof row.userKey !== "string") return [];
          return [{ tableId: row.tableId, userKey: row.userKey }];
        })
      : [];
    const added = Array.isArray(record.added)
      ? record.added.flatMap((item) => {
          if (!item || typeof item !== "object") return [];
          const row = item as FixtureTable;
          if (typeof row.id !== "string" || typeof row.title !== "string") return [];
          if (typeof row.startsAt !== "string" || typeof row.endsAt !== "string") return [];
          if (typeof row.capacity !== "number" || row.status !== "scheduled") return [];
          return [{ ...row, held: 0, title: row.title.slice(0, 80) }];
        })
      : [];
    const cancelledIds = Array.isArray(record.cancelledIds)
      ? record.cancelledIds.filter((item): item is string => typeof item === "string")
      : [];
    return {
      claims: claims.slice(0, 100),
      added: added.slice(0, MAX_ADDED),
      cancelledIds: cancelledIds.slice(0, 100),
    };
  } catch {
    return EMPTY_MOCK;
  }
}

export function materializeTables(state: MockState, fixtures: readonly FixtureTable[] = WANDERLUST_FIXTURES): WanderlustTable[] {
  const cancelled = new Set(state.cancelledIds);
  const rows = [...fixtures, ...state.added];
  return rows.map((row) => {
    const claimedBy = [
      ...heldKeys(row.id, row.held),
      ...state.claims.filter((claim) => claim.tableId === row.id).map((claim) => claim.userKey),
    ];
    return {
      id: row.id,
      title: row.title,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      capacity: row.capacity,
      status: cancelled.has(row.id) ? "cancelled" : row.status,
      claimedBy: [...new Set(claimedBy)],
    };
  });
}

export function addMockClaim(state: MockState, tableId: string, userKey: string): MockState {
  if (state.claims.some((claim) => claim.tableId === tableId && claim.userKey === userKey)) return state;
  return { ...state, claims: [...state.claims, { tableId, userKey }] };
}

export function removeMockClaim(state: MockState, tableId: string, userKey: string): MockState {
  return {
    ...state,
    claims: state.claims.filter((claim) => claim.tableId !== tableId || claim.userKey !== userKey),
  };
}

export function addMockTable(state: MockState, table: WanderlustTable): { ok: true; state: MockState } | { ok: false } {
  if (state.added.length >= MAX_ADDED) return { ok: false };
  const row: FixtureTable = {
    id: table.id,
    title: table.title,
    startsAt: table.startsAt,
    endsAt: table.endsAt,
    capacity: table.capacity,
    status: "scheduled",
    held: 0,
  };
  return { ok: true, state: { ...state, added: [...state.added, row] } };
}

export function cancelMockTable(state: MockState, tableId: string): MockState {
  if (state.cancelledIds.includes(tableId)) return state;
  return { ...state, cancelledIds: [...state.cancelledIds, tableId] };
}
