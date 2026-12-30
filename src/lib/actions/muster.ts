"use server";

import { revalidatePath } from "next/cache";
import { actionClient, dbError, requireRole } from "@/lib/action-client";
import type { ActionResult } from "@/lib/types";

function touch() {
  revalidatePath("/muster");
  revalidatePath("/trainer");
  revalidatePath("/character");
  revalidatePath("/check-in");
  revalidatePath("/schedule");
  revalidatePath("/missions");
  revalidatePath("/");
  revalidatePath("/work");
  revalidatePath("/goals");
  revalidatePath("/squad");
}

export async function recordMuster(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("approver");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("record_table_muster", {
    p_session_id: String(formData.get("session_id") ?? ""),
    p_squad_id: String(formData.get("squad_id") ?? ""),
    p_lines: [
      {
        character_id: String(formData.get("character_id") ?? ""),
        workouts: Number(formData.get("workouts") ?? 0),
        nutrition: Number(formData.get("nutrition") ?? 0),
        mental: Number(formData.get("mental") ?? 0),
        social: Number(formData.get("social") ?? 0),
      },
    ],
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  touch();
  return { ok: true };
}

export async function approveSquadMuster(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("approver");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("approve_squad_muster", {
    p_session_id: String(formData.get("session_id") ?? ""),
    p_squad_id: String(formData.get("squad_id") ?? ""),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  touch();
  return { ok: true };
}

export async function finalizeStats(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("approver");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("finalize_character_build", {
    p_character_id: String(formData.get("character_id") ?? ""),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  touch();
  return { ok: true };
}

export async function finalizeSquadStats(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("approver");
  if (denied) return denied;
  if (String(formData.get("confirm") ?? "") !== "yes") return { error: "Confirm how many items this finalizes first." };
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("finalize_squad_build", {
    p_squad_id: String(formData.get("squad_id") ?? ""),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  touch();
  return { ok: true };
}

export async function awardBuff(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const sessionId = String(formData.get("session_id") ?? "");
  const { error: rpcError } = await supabase.rpc("award_buff", {
    p_character_id: String(formData.get("character_id") ?? ""),
    p_buff_id: String(formData.get("buff_id") ?? ""),
    p_session_id: sessionId || null,
    p_note: String(formData.get("note") ?? ""),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  touch();
  return { ok: true };
}

export async function sealPlayer(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("approver");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { data, error: rpcError } = await supabase.rpc("seal_player_growth", {
    p_character_id: String(formData.get("character_id") ?? ""),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  touch();
  return { ok: true, note: `Sealed ${Number(data ?? 0)}` };
}

export async function sealSquad(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("approver");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { data, error: rpcError } = await supabase.rpc("seal_squad_growth", {
    p_squad_id: String(formData.get("squad_id") ?? ""),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  touch();
  return { ok: true, note: `Sealed ${Number(data ?? 0)}` };
}

export async function markShoutedOut(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("approver");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("mark_shout_out", {
    p_id: String(formData.get("welcome_back_id") ?? ""),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  touch();
  return { ok: true, note: "Shouted out" };
}

export async function enrollCohort(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("staff");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const ids = formData.getAll("character_id").map((value) => String(value)).filter(Boolean);
  if (ids.length === 0) return { error: "Pick the first-time recruits to add." };
  const { data, error: rpcError } = await supabase.rpc("enroll_first_time_recruits", {
    p_cohort: "c0c0c0c0-c0c0-40c0-80c0-c0c0c0c0c0c1",
    p_character_ids: ids,
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  touch();
  const added = Number(data ?? 0);
  if (added === 0) return { error: "None of those players are first-time recruits." };
  return { ok: true, note: `Added ${added} first-time recruit${added === 1 ? "" : "s"}.` };
}

export async function useBuff(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("use_character_buff", {
    p_id: String(formData.get("buff_row_id") ?? ""),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  revalidatePath("/character");
  return { ok: true };
}
