"use server";

import { revalidatePath } from "next/cache";
import { actionClient, dbError } from "@/lib/action-client";
import { normalizePlay } from "@/lib/rules/play-state";
import type { ActionResult } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveDmSessionNote(formData: FormData): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const { data: profile } = await supabase.from("profiles").select("app_role").eq("id", user.id).maybeSingle();
  const role = profile?.app_role;
  if (role !== "dm" && role !== "admin") return { error: "DM or admin role required." };
  const sessionId = String(formData.get("session_id") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  if (!UUID.test(sessionId)) return { error: "Choose a session." };
  if (!body || body.length > 4000) return { error: "Write a note." };
  const { data: membership } = await supabase
    .from("guild_memberships")
    .select("guild_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership?.guild_id) return { error: "Join the company first." };
  const { error: insertError } = await supabase.from("dm_notes").insert({
    guild_id: membership.guild_id,
    session_id: sessionId,
    body,
    created_by: user.id,
  });
  const message = dbError(insertError);
  if (message) {
    if (/row-level|permission denied|policy/i.test(message)) return { error: "That note could not be saved." };
    return { error: message };
  }
  revalidatePath("/dm");
  revalidatePath("/notes");
  return { ok: true };
}

export async function saveRecruitTablePatch(formData: FormData): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const { data: profile } = await supabase.from("profiles").select("app_role").eq("id", user.id).maybeSingle();
  const role = profile?.app_role;
  if (role !== "dm" && role !== "admin") return { error: "DM or admin role required." };
  const characterId = String(formData.get("character_id") ?? "");
  if (!UUID.test(characterId)) return { error: "Choose a recruit." };
  const { data: row, error: readError } = await supabase.from("characters").select("id, play").eq("id", characterId).maybeSingle();
  const missing = dbError(readError);
  if (missing) return { error: missing };
  if (!row) return { error: "That sheet is not in this company." };
  const play = normalizePlay(row.play);
  if (formData.has("current_hp")) {
    const hp = Number(formData.get("current_hp"));
    if (Number.isFinite(hp)) play.currentHp = Math.max(0, Math.min(999, Math.floor(hp)));
  }
  if (formData.has("inspiration")) play.inspiration = formData.get("inspiration") === "on" || formData.get("inspiration") === "true";
  const { error: updateError } = await supabase.from("characters").update({ play }).eq("id", characterId);
  const message = dbError(updateError);
  if (message) return { error: message };
  revalidatePath("/dm");
  revalidatePath("/character");
  return { ok: true };
}
