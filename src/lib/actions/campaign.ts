"use server";

import { revalidatePath } from "next/cache";
import { actionClient, dbError } from "@/lib/action-client";
import { scheduleDiscordProgress } from "@/lib/notify/discord-progress";
import { weeklyCheckinAnswersFromForm, weeklyCheckinUnchanged } from "@/lib/rules/checkin-discord";
import { weeksShowedUpLabel } from "@/lib/rules/showed-up";
import { checkinWeekToFile } from "@/lib/rules/checkin-week";
import type { ActionResult } from "@/lib/types";

function refresh() {
  revalidatePath("/");
  revalidatePath("/missions");
  revalidatePath("/notes");
  revalidatePath("/schedule");
  revalidatePath("/character");
}

export async function submitCheckin(formData: FormData): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const { data: today } = await supabase.rpc("company_today");
  const companyDay = typeof today === "string" && /^\d{4}-\d{2}-\d{2}/.test(today) ? today.slice(0, 10) : checkinWeekToFile(new Date().toISOString().slice(0, 10));
  const week = checkinWeekToFile(companyDay);
  const answers = weeklyCheckinAnswersFromForm(formData);
  const { data: character } = await supabase.from("characters").select("id").eq("user_id", user.id).maybeSingle();
  const { data: existingCheckin } = character?.id
    ? await supabase
        .from("weekly_checkins")
        .select("workouts, wis, int_mark, cha, wis_na, int_na, cha_na, note, injury_sub, bonus_count, bonus_activities")
        .eq("character_id", character.id)
        .eq("week_start", week)
        .maybeSingle()
    : { data: null };
  const unchangedResubmit = weeklyCheckinUnchanged(existingCheckin, answers);
  const { error: rpcError } = await supabase.rpc("submit_weekly_checkin", {
    p_week_start: week,
    p_workouts: answers.workouts,
    p_bonus_count: 0,
    p_bonus_activities: "",
    p_wis: formData.get("wis") === "on",
    p_int: formData.get("int_mark") === "on",
    p_cha: formData.get("cha") === "on",
    p_note: String(formData.get("note") ?? ""),
    p_injury: formData.get("injury_sub") === "on",
    p_wis_na: formData.get("wis_na") === "on",
    p_int_na: formData.get("int_na") === "on",
    p_cha_na: formData.get("cha_na") === "on",
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  if (!unchangedResubmit) await scheduleDiscordProgress(supabase, { kind: "checkin" });
  const [statusResult, weeksResult] = await Promise.all([
    supabase.rpc("squad_checkin_status"),
    character?.id ? supabase.rpc("weeks_showed_up", { p_character_id: character.id }) : Promise.resolve({ data: null }),
  ]);
  const status = statusResult.data as { filed?: number; squad_size?: number } | null;
  const filed = Number(status?.filed ?? 0);
  const size = Number(status?.squad_size ?? 0);
  const weeks = typeof weeksResult.data === "number" ? weeksResult.data : 0;
  revalidatePath("/check-in");
  revalidatePath("/");
  revalidatePath("/missions");
  revalidatePath("/squad");
  return {
    ok: true,
    note: `Filed. Thank you. ${weeksShowedUpLabel(weeks)} Your coach sees this before Saturday. Your squad: ${filed} of ${size} have filed.`,
  };
}

export async function saveBuildPlan(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("save_build_plan", {
    p_character_id: String(formData.get("character_id") ?? ""),
    p_strength: Number(formData.get("strength") ?? 8),
    p_dexterity: Number(formData.get("dexterity") ?? 8),
    p_constitution: Number(formData.get("constitution") ?? 8),
    p_intelligence: Number(formData.get("intelligence") ?? 8),
    p_wisdom: Number(formData.get("wisdom") ?? 8),
    p_charisma: Number(formData.get("charisma") ?? 8),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  revalidatePath("/character");
  return { ok: true };
}

export async function approveActivity(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("approve_log", {
    p_kind: String(formData.get("kind") ?? ""),
    p_log_id: String(formData.get("log_id") ?? ""),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function advanceMilestone(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("advance_milestone", {
    p_character_id: String(formData.get("character_id") ?? ""),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function correctAttendance(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("correct_attendance", {
    p_session_id: String(formData.get("session_id") ?? ""),
    p_character_id: String(formData.get("character_id") ?? ""),
    p_present: formData.get("present") === "true",
    p_loot_share: formData.get("loot_share") === "true",
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function saveStaffNote(formData: FormData): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const { data: membership } = await supabase
    .from("guild_memberships")
    .select("guild_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership?.guild_id) return { error: "Join the company first." };
  const sessionId = String(formData.get("session_id") ?? "");
  const characterId = String(formData.get("character_id") ?? "");
  const squadId = String(formData.get("squad_id") ?? "");
  if (!sessionId && !characterId && !squadId) {
    return { error: "Pick a session, a player, or a squad." };
  }
  const { error: insertError } = await supabase.from("dm_notes").insert({
    guild_id: membership.guild_id,
    session_id: sessionId || null,
    character_id: characterId || null,
    squad_id: squadId || null,
    body: String(formData.get("body") ?? "").trim(),
    created_by: user.id,
  });
  const message = dbError(insertError);
  if (message) return { error: message };
  revalidatePath("/notes");
  return { ok: true };
}

export async function saveCalendarEvent(formData: FormData): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const { data: membership } = await supabase
    .from("guild_memberships")
    .select("guild_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership?.guild_id) return { error: "Join the company first." };
  const start = String(formData.get("start") ?? "");
  const { error: insertError } = await supabase.from("calendar_events").insert({
    guild_id: membership.guild_id,
    title: String(formData.get("title") ?? "").trim(),
    description: String(formData.get("description") ?? "").trim() || null,
    start_time: start ? `${start}T12:00:00` : null,
    type: String(formData.get("type") ?? "training"),
    created_by: user.id,
  });
  const message = dbError(insertError);
  if (message) return { error: message };
  revalidatePath("/schedule");
  return { ok: true };
}
