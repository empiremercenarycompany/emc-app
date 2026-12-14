"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { claimDenialCopy, newTableFailureCopy, WANDERLUST_COPY } from "@/lib/wanderlust/copy";
import { isDraftStaff, readMyRole, wanderlustDbMessage } from "@/lib/wanderlust/db";
import {
  addMockClaim,
  addMockTable,
  cancelMockTable,
  materializeTables,
  removeMockClaim,
} from "@/lib/wanderlust/fixtures";
import { safeWanderlustPath, wanderlustFixtureWritesAllowed, wanderlustMvpEnabled, wanderlustUseDatabase } from "@/lib/wanderlust/flag";
import { readMockState, readSamplePlayer, writeMockState, writeSamplePlayer } from "@/lib/wanderlust/mock-store";
import { assessClaim, assessNewTable, assessRelease, isViewerKey } from "@/lib/wanderlust/model";
import { isUuid } from "@/lib/wanderlust/time";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

function refresh(tableId?: string) {
  revalidatePath("/wanderlust");
  revalidatePath("/wanderlust/sign-ups");
  revalidatePath("/wanderlust/dm");
  if (tableId && isUuid(tableId)) revalidatePath(`/wanderlust/tables/${tableId}`);
}

function off(): ActionResult | null {
  if (!wanderlustMvpEnabled()) return { error: WANDERLUST_COPY.unavailable };
  return null;
}

async function actorKey(): Promise<string | null> {
  const supabase = await createClient();
  if (supabase) {
    const { data } = await supabase.auth.getUser();
    if (data.user && isUuid(data.user.id)) return data.user.id;
  }
  if (!wanderlustFixtureWritesAllowed()) return null;
  return (await readSamplePlayer()) ? "sample" : null;
}

export async function continueAsSamplePlayer(formData: FormData): Promise<ActionResult> {
  const blocked = off();
  if (blocked) return blocked;
  if (!wanderlustFixtureWritesAllowed()) return { error: WANDERLUST_COPY.readOnly };
  await writeSamplePlayer();
  redirect(safeWanderlustPath(String(formData.get("next") ?? "")));
}

export async function claimWanderlustSeat(formData: FormData): Promise<ActionResult> {
  const blocked = off();
  if (blocked) return blocked;
  const tableId = String(formData.get("table_id") ?? "");
  if (!isUuid(tableId)) return { error: WANDERLUST_COPY.missing };
  const ageConfirmed = formData.get("age_confirmed") === "yes";
  if (wanderlustUseDatabase()) return claimInDatabase(tableId, ageConfirmed);
  if (!wanderlustFixtureWritesAllowed()) return { error: WANDERLUST_COPY.readOnly };
  const userKey = await actorKey();
  if (!userKey || !isViewerKey(userKey)) return { error: WANDERLUST_COPY.signInFirst };
  const state = await readMockState();
  const table = materializeTables(state).find((row) => row.id === tableId) ?? null;
  const assessed = assessClaim({ table, userKey, ageConfirmed, now: new Date() });
  if (!assessed.ok) return { error: claimDenialCopy(assessed.reason) };
  const saved = await writeMockState(addMockClaim(state, tableId, userKey));
  if (!saved) return { error: WANDERLUST_COPY.couldNot };
  refresh(tableId);
  return { ok: true, note: WANDERLUST_COPY.claimOk };
}

export async function releaseWanderlustSeat(formData: FormData): Promise<ActionResult> {
  const blocked = off();
  if (blocked) return blocked;
  const tableId = String(formData.get("table_id") ?? "");
  if (!isUuid(tableId)) return { error: WANDERLUST_COPY.missing };
  if (wanderlustUseDatabase()) return releaseInDatabase(tableId);
  if (!wanderlustFixtureWritesAllowed()) return { error: WANDERLUST_COPY.readOnly };
  const userKey = await actorKey();
  if (!userKey || !isViewerKey(userKey)) return { error: WANDERLUST_COPY.signInFirst };
  const state = await readMockState();
  const table = materializeTables(state).find((row) => row.id === tableId) ?? null;
  const assessed = assessRelease({ table, userKey });
  if (!assessed.ok) return { error: assessed.reason === "missing" ? WANDERLUST_COPY.missing : WANDERLUST_COPY.notYours };
  const saved = await writeMockState(removeMockClaim(state, tableId, userKey));
  if (!saved) return { error: WANDERLUST_COPY.couldNot };
  refresh(tableId);
  return { ok: true, note: WANDERLUST_COPY.releaseOk };
}

export async function addWanderlustTable(formData: FormData): Promise<ActionResult> {
  const blocked = off();
  if (blocked) return blocked;
  const input = {
    title: String(formData.get("title") ?? ""),
    date: String(formData.get("date") ?? ""),
    start: String(formData.get("start") ?? ""),
    end: String(formData.get("end") ?? ""),
    capacity: String(formData.get("capacity") ?? ""),
  };
  const assessed = assessNewTable(input, new Date(), crypto.randomUUID());
  if (!assessed.ok) return { error: newTableFailureCopy(assessed.reason) };
  if (wanderlustUseDatabase()) return createInDatabase(assessed.table);
  if (!wanderlustFixtureWritesAllowed()) return { error: WANDERLUST_COPY.dmReadOnly };
  const state = await readMockState();
  const added = addMockTable(state, assessed.table);
  if (!added.ok) return { error: WANDERLUST_COPY.sampleFull };
  const saved = await writeMockState(added.state);
  if (!saved) return { error: WANDERLUST_COPY.couldNot };
  refresh(assessed.table.id);
  return { ok: true, note: WANDERLUST_COPY.added };
}

export async function cancelWanderlustTable(formData: FormData): Promise<ActionResult> {
  const blocked = off();
  if (blocked) return blocked;
  const tableId = String(formData.get("table_id") ?? "");
  if (!isUuid(tableId)) return { error: WANDERLUST_COPY.missing };
  if (wanderlustUseDatabase()) return cancelInDatabase(tableId);
  if (!wanderlustFixtureWritesAllowed()) return { error: WANDERLUST_COPY.dmReadOnly };
  const state = await readMockState();
  const table = materializeTables(state).find((row) => row.id === tableId) ?? null;
  if (!table) return { error: WANDERLUST_COPY.missing };
  if (table.status === "cancelled") return { error: WANDERLUST_COPY.closed };
  const saved = await writeMockState(cancelMockTable(state, tableId));
  if (!saved) return { error: WANDERLUST_COPY.couldNot };
  refresh(tableId);
  return { ok: true, note: WANDERLUST_COPY.cancelledNote };
}

async function claimInDatabase(tableId: string, ageConfirmed: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  if (!supabase) return { error: WANDERLUST_COPY.dbNotApplied };
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: WANDERLUST_COPY.signInFirst };
  const { error } = await supabase.rpc("wanderlust_claim_seat", {
    p_table_id: tableId,
    p_age_confirmed: ageConfirmed,
  });
  if (error) return { error: wanderlustDbMessage(error.message) };
  refresh(tableId);
  return { ok: true, note: WANDERLUST_COPY.claimSaved };
}

async function releaseInDatabase(tableId: string): Promise<ActionResult> {
  const supabase = await createClient();
  if (!supabase) return { error: WANDERLUST_COPY.dbNotApplied };
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: WANDERLUST_COPY.signInFirst };
  const { error } = await supabase.rpc("wanderlust_release_seat", { p_table_id: tableId });
  if (error) return { error: wanderlustDbMessage(error.message) };
  refresh(tableId);
  return { ok: true, note: WANDERLUST_COPY.releaseSaved };
}

async function createInDatabase(table: { title: string; startsAt: string; endsAt: string; capacity: number }): Promise<ActionResult> {
  const supabase = await createClient();
  if (!supabase) return { error: WANDERLUST_COPY.dbNotApplied };
  const role = await readMyRole();
  if (!isDraftStaff(role)) return { error: WANDERLUST_COPY.dmRoleRequired };
  const { error } = await supabase.rpc("wanderlust_create_table", {
    p_title: table.title,
    p_starts_at: table.startsAt,
    p_ends_at: table.endsAt,
    p_capacity: table.capacity,
  });
  if (error) return { error: wanderlustDbMessage(error.message) };
  refresh();
  return { ok: true, note: WANDERLUST_COPY.addedSaved };
}

async function cancelInDatabase(tableId: string): Promise<ActionResult> {
  const supabase = await createClient();
  if (!supabase) return { error: WANDERLUST_COPY.dbNotApplied };
  const role = await readMyRole();
  if (!isDraftStaff(role)) return { error: WANDERLUST_COPY.dmRoleRequired };
  const { error } = await supabase.rpc("wanderlust_cancel_table", { p_table_id: tableId });
  if (error) return { error: wanderlustDbMessage(error.message) };
  refresh(tableId);
  return { ok: true, note: WANDERLUST_COPY.cancelledSaved };
}
