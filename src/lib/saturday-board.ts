import type { SupabaseClient } from "@supabase/supabase-js";
import {
  TABLE_SIZE,
  TABLE_SLOTS,
  TABLE_STARTS,
  hallForApp,
  type PendingSeat,
  type PlacedSquad,
  type SaturdayTable,
} from "@/lib/rules/saturday-tables";

type BoardRow = {
  squad_id?: unknown;
  squad_name?: unknown;
  timeslot_id?: unknown;
  starts_on?: unknown;
  placed?: unknown;
};

function clean(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** When the pending count cannot be loaded, show every table as full. */
function fullPending(): PendingSeat[] {
  return TABLE_STARTS.flatMap((startsOn) =>
    TABLE_SLOTS.map((timeslotId) => ({ timeslotId, startsOn, pending: TABLE_SIZE })),
  );
}

function missingFunction(message: string): boolean {
  return /does not exist|schema cache/i.test(message);
}

/** Placed seats from characters assigned to a squad. Names only when the caller is signed in. */
export async function loadSaturdayHall(
  supabase: SupabaseClient,
  showNames: boolean,
): Promise<SaturdayTable[]> {
  const [board, pendingRows] = await Promise.all([
    supabase.rpc("saturday_table_board"),
    supabase.rpc("saturday_pending_seats"),
  ]);
  const { data, error } = board;
  if (error && !missingFunction(error.message)) {
    console.error(JSON.stringify({ source: "saturday-board", result: "board-unavailable" }));
    return hallForApp([], showNames, fullPending());
  }
  if (!Array.isArray(data)) return hallForApp([], showNames);
  const squads: PlacedSquad[] = (data as BoardRow[]).map((row) => ({
    id: clean(row.squad_id),
    name: clean(row.squad_name),
    timeslotId: clean(row.timeslot_id),
    startsOn: clean(row.starts_on).slice(0, 10),
    placed: typeof row.placed === "number" ? row.placed : Number(row.placed ?? 0),
  }));
  const pendingBroken = Boolean(pendingRows.error) && !missingFunction(pendingRows.error?.message ?? "");
  if (pendingBroken) {
    console.error(JSON.stringify({ source: "saturday-board", result: "pending-unavailable" }));
  }
  const pending: PendingSeat[] = pendingBroken
    ? fullPending()
    : Array.isArray(pendingRows.data)
      ? (pendingRows.data as { timeslot_id?: unknown; starts_on?: unknown; pending?: unknown }[]).map((row) => ({
          timeslotId: clean(row.timeslot_id),
          startsOn: clean(row.starts_on).slice(0, 10),
          pending: typeof row.pending === "number" ? row.pending : Number(row.pending ?? 0),
        }))
      : [];
  return hallForApp(
    squads.filter((squad) => squad.timeslotId && squad.startsOn),
    showNames,
    pending.filter((row) => row.timeslotId && row.startsOn),
  );
}
