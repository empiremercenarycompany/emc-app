import { WANDERLUST_COPY } from "@/lib/wanderlust/copy";
import { heldKeys, type WanderlustTable } from "@/lib/wanderlust/model";
import { isUuid } from "@/lib/wanderlust/time";
import { createAnonClient, createClient } from "@/lib/supabase/server";

type ScheduleRow = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  seats_left: number;
  status?: string;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  return value as Record<string, unknown>;
}

function asScheduleRow(value: unknown, withStatus: boolean): ScheduleRow | null {
  const row = asRecord(value);
  if (!row) return null;
  if (typeof row.id !== "string" || !isUuid(row.id)) return null;
  if (typeof row.title !== "string" || typeof row.starts_at !== "string" || typeof row.ends_at !== "string") return null;
  if (typeof row.capacity !== "number" || typeof row.seats_left !== "number") return null;
  const status = typeof row.status === "string" ? row.status : "scheduled";
  if (withStatus && status !== "scheduled" && status !== "cancelled") return null;
  return {
    id: row.id,
    title: row.title,
    starts_at: row.starts_at,
    ends_at: row.ends_at,
    capacity: row.capacity,
    seats_left: row.seats_left,
    status,
  };
}

function holders(row: ScheduleRow, viewerKey: string | null, viewerHolds: boolean): string[] {
  const taken = Math.max(0, Math.floor(row.capacity) - Math.floor(row.seats_left));
  const anonymous = heldKeys(row.id, viewerHolds ? Math.max(0, taken - 1) : taken);
  if (viewerHolds && viewerKey) return [...anonymous, viewerKey];
  return anonymous;
}

function toTable(row: ScheduleRow, viewerKey: string | null, viewerHolds: boolean): WanderlustTable {
  const status = row.status === "cancelled" ? "cancelled" : "scheduled";
  return {
    id: row.id,
    title: row.title,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    capacity: row.capacity,
    status,
    claimedBy: holders(row, viewerKey, viewerHolds),
  };
}

/** Known draft sentences pass through. Anything else stays off the screen. */
export function wanderlustDbMessage(message: string | null | undefined): string {
  const text = (message ?? "").trim();
  if (!text) return WANDERLUST_COPY.couldNot;
  const known = [
    WANDERLUST_COPY.signInFirst,
    WANDERLUST_COPY.ageRequired,
    WANDERLUST_COPY.missing,
    WANDERLUST_COPY.closed,
    WANDERLUST_COPY.started,
    WANDERLUST_COPY.already,
    WANDERLUST_COPY.full,
    WANDERLUST_COPY.notYours,
    WANDERLUST_COPY.dmRoleRequired,
    WANDERLUST_COPY.badTitle,
    WANDERLUST_COPY.badCapacity,
    WANDERLUST_COPY.badWhen,
    WANDERLUST_COPY.badFuture,
  ];
  if (known.some((sentence) => text.includes(sentence))) {
    return known.find((sentence) => text.includes(sentence)) ?? WANDERLUST_COPY.couldNot;
  }
  if (/schema cache|could not find the function|could not find the table|relation .+ does not exist/i.test(text)) {
    return WANDERLUST_COPY.dbNotApplied;
  }
  return WANDERLUST_COPY.couldNot;
}

export async function readSignedInUserId(): Promise<string | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  const id = data.user?.id ?? "";
  return isUuid(id) ? id : null;
}

export async function readOwnClaimIds(userId: string): Promise<Set<string> | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("wanderlust_claims").select("table_id").eq("user_id", userId).eq("status", "claimed");
  if (error || !Array.isArray(data)) return null;
  const ids = data.flatMap((row) => {
    const record = asRecord(row);
    return record && typeof record.table_id === "string" ? [record.table_id] : [];
  });
  return new Set(ids);
}

export async function readPublicSchedule(viewerKey: string | null, ownClaims: Set<string>): Promise<WanderlustTable[] | null> {
  const supabase = createAnonClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("wanderlust_public_schedule");
  if (error || !Array.isArray(data)) return null;
  const rows = data.map((item) => asScheduleRow(item, false));
  if (rows.some((row) => !row)) return null;
  return rows.map((row) => toTable(row as ScheduleRow, viewerKey, Boolean(viewerKey && ownClaims.has((row as ScheduleRow).id))));
}

export async function readStaffSchedule(viewerKey: string | null, ownClaims: Set<string>): Promise<
  { ok: true; tables: WanderlustTable[] } | { ok: false; message: string }
> {
  const supabase = await createClient();
  if (!supabase) return { ok: false, message: WANDERLUST_COPY.dbNotApplied };
  const { data, error } = await supabase.rpc("wanderlust_staff_schedule");
  if (error) return { ok: false, message: wanderlustDbMessage(error.message) };
  if (!Array.isArray(data)) return { ok: false, message: WANDERLUST_COPY.couldNot };
  const rows = data.map((item) => asScheduleRow(item, true));
  if (rows.some((row) => !row)) return { ok: false, message: WANDERLUST_COPY.couldNot };
  return {
    ok: true,
    tables: rows.map((row) => toTable(row as ScheduleRow, viewerKey, Boolean(viewerKey && ownClaims.has((row as ScheduleRow).id)))),
  };
}

export async function readMyRole(): Promise<"player" | "dm" | "admin" | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("wanderlust_my_role");
  if (error || typeof data !== "string") return null;
  if (data === "player" || data === "dm" || data === "admin") return data;
  return null;
}

export function isDraftStaff(role: string | null): boolean {
  return role === "dm" || role === "admin";
}
