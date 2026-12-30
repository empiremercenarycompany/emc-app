"use server";

import { revalidatePath } from "next/cache";
import { actionClient, asImpact, dbError, requireRole } from "@/lib/action-client";
import {
  CMART_CHECKS,
  cmartComplete,
  cmartFieldsPresent,
  cmartRequired,
  emptyCmartAnswers,
  flagsFromAnswers,
  goalFromAnswers,
  mentalCategory,
  readCmartAnswers,
} from "@/lib/rules/cmart";
import { duplicateGoalTitle } from "@/lib/rules/goal-title";
import { scheduleDiscordProgress } from "@/lib/notify/discord-progress";
import { withWorkoutGoalProgress } from "@/lib/workout-goal-progress";
import { bankPoolForWorkout } from "@/lib/rules/activity";
import { manualProgressBlocked } from "@/lib/rules/missions";
import type { ActionResult } from "@/lib/types";

function touch() {
  revalidatePath("/");
  revalidatePath("/work");
  revalidatePath("/goals");
  revalidatePath("/character");
  revalidatePath("/missions");
  revalidatePath("/squad");
  revalidatePath("/journal");
  revalidatePath("/trainer");
  revalidatePath("/check-in");
}

export async function logWorkout(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const custom = formData.get("is_custom") !== "false";
  const payload: Record<string, string> = {
    date: String(formData.get("date") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    sets: String(formData.get("sets") ?? ""),
    reps: String(formData.get("reps") ?? ""),
    weight: String(formData.get("weight") ?? ""),
    duration_minutes: String(formData.get("duration_minutes") ?? ""),
    client_id: crypto.randomUUID(),
    is_custom: custom ? "true" : "false",
    bank_pool: bankPoolForWorkout({
      type: String(formData.get("type") ?? ""),
      bankPool: String(formData.get("bank_pool") ?? ""),
      badDay: formData.get("bad_day") === "on",
    }),
    bad_day: formData.get("bad_day") === "on" ? "true" : "false",
  };
  if (custom) {
    payload.exercise = String(formData.get("exercise") ?? "");
    payload.type = String(formData.get("type") ?? "");
  } else {
    payload.library_workout_id = String(formData.get("library_workout_id") ?? "");
    payload.equipment = String(formData.get("equipment") ?? "");
  }
  const objective = String(formData.get("objective_id") ?? "");
  if (objective) payload.objective_id = objective;

  const { data, error: rpcError } = await supabase.rpc("log_activity", {
    p_kind: "workout",
    p_payload: payload,
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  const mappedObjective = payload.objective_id
    ? await supabase
        .from("mission_progress_mappings")
        .select("objective_id")
        .eq("objective_id", payload.objective_id)
        .maybeSingle()
    : { data: null, error: null };
  const skipManualObjective = Boolean(payload.objective_id && !mappedObjective.error && mappedObjective.data);
  const objectiveDelta = payload.objective_id && !skipManualObjective
    ? Number(formData.get("objective_amount") ?? 1)
    : null;
  await scheduleDiscordProgress(supabase, {
    kind: "workout",
    type: payload.type ?? null,
    libraryWorkoutId: payload.library_workout_id ?? null,
    objectiveId: skipManualObjective ? null : (payload.objective_id ?? null),
    delta: objectiveDelta != null && Number.isFinite(objectiveDelta) ? objectiveDelta : payload.objective_id && !skipManualObjective ? 1 : null,
  });
  touch();
  const impact = await withWorkoutGoalProgress(supabase, asImpact(data), {
    type: payload.type ?? null,
    bankPool: payload.bank_pool ?? null,
    libraryWorkoutId: payload.library_workout_id ?? null,
  });
  return { impact };
}

export async function logGoal(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const goalId = String(formData.get("goal_id") ?? "");
  const { data: goal } = await supabase
    .from("goals")
    .select("category, cmart_clear, cmart_measurable, cmart_attainable, cmart_relevant, cmart_timed")
    .eq("id", goalId)
    .maybeSingle();
  const { data: config } = await supabase.from("scoring_config").select("mental_goal_cmart").eq("id", 1).maybeSingle();
  if (
    goal &&
    mentalCategory(String(goal.category)) &&
    cmartRequired(config?.mental_goal_cmart) &&
    !cmartComplete({
      cmart_clear: Boolean(goal.cmart_clear),
      cmart_measurable: Boolean(goal.cmart_measurable),
      cmart_attainable: Boolean(goal.cmart_attainable),
      cmart_relevant: Boolean(goal.cmart_relevant),
      cmart_timed: Boolean(goal.cmart_timed),
    })
  ) {
    return { error: "Answer each part of the goal before it can count." };
  }
  const { data, error: rpcError } = await supabase.rpc("log_activity", {
    p_kind: "goal",
    p_payload: {
      goal_id: String(formData.get("goal_id") ?? ""),
      date: String(formData.get("date") ?? ""),
      notes: String(formData.get("notes") ?? ""),
    },
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  touch();
  return { impact: asImpact(data) };
}

export async function createFirstGoal(input: {
  category: string;
  title: string;
  days: number;
  answers: Record<string, string>;
}): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const { data: character } = await supabase.from("characters").select("id").eq("user_id", user.id).maybeSingle();
  if (!character) return { error: "Create a character first." };
  const mental = input.category === "intelligence" || input.category === "wisdom";
  const answers = {
    cmart_clear: input.answers.cmart_clear ?? input.title,
    cmart_measurable: input.answers.cmart_measurable ?? "",
    cmart_attainable: input.answers.cmart_attainable ?? "",
    cmart_relevant: input.answers.cmart_relevant ?? "",
    cmart_timed: input.answers.cmart_timed ?? "",
  };
  const row: Record<string, string | number | boolean | null> = {
    character_id: character.id,
    category: input.category,
    title: input.title,
    description: mental ? goalFromAnswers(answers).description : null,
    weekly_target: input.days,
    is_active: true,
  };
  if (mental) {
    for (const check of CMART_CHECKS) row[check.id] = answers[check.id].trim().length > 0;
  }
  const { error: insertError } = await supabase.from("goals").insert(row);
  const message = dbError(insertError);
  if (message) return { error: message };
  touch();
  return { ok: true };
}

export async function createGoal(formData: FormData): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const { data: character } = await supabase.from("characters").select("id, level").eq("user_id", user.id).maybeSingle();
  if (!character) return { error: "Create a character first." };
  let periodStart = String(formData.get("period_start") ?? "");
  let periodEnd = String(formData.get("period_end") ?? "");
  let dueOn = "";
  const cadence = String(formData.get("cadence") ?? "");
  if (cadence === "week") {
    const today = new Date();
    const day = today.getUTCDay() || 7;
    today.setUTCDate(today.getUTCDate() + (5 - day));
    dueOn = today.toISOString().slice(0, 10);
    periodStart = "";
    periodEnd = "";
  } else if (cadence === "month") {
    const today = new Date();
    const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0));
    periodStart = start.toISOString().slice(0, 10);
    periodEnd = end.toISOString().slice(0, 10);
  } else if (cadence === "open") {
    periodStart = "";
    periodEnd = "";
  } else {
    if (periodEnd && !periodStart) periodStart = periodEnd;
    if (periodStart && !periodEnd) periodEnd = periodStart;
  }
  const parentId = String(formData.get("parent_id") ?? "").trim();
  const longTerm = parentId ? false : formData.get("is_long_term") === "on";
  if ((parentId || longTerm) && character.level !== 3) {
    return { error: "Long-term goals toward level 4 are for level 3." };
  }
  const category = String(formData.get("category") ?? "");
  const mental = mentalCategory(category);
  const shaped = mental && cmartFieldsPresent(formData);
  const answers = shaped ? readCmartAnswers(formData) : null;
  const built = answers ? goalFromAnswers(answers) : null;
  const title = (built ? built.title : String(formData.get("title") ?? "")).trim();
  if (!title) return { error: shaped ? "Write what you will do." : "Write the goal." };
  const flags = flagsFromAnswers(answers ?? emptyCmartAnswers());
  const { data: config } = await supabase.from("scoring_config").select("mental_goal_cmart").eq("id", 1).maybeSingle();
  const required = cmartRequired(config?.mental_goal_cmart);
  const { data: existing } = await supabase.from("goals").select("id, title, category").eq("character_id", character.id);
  if (duplicateGoalTitle(existing ?? [], category, title)) {
    return { error: "You already have that goal for this stat." };
  }
  const active = !mental || !required || cmartComplete(flags);
  const row: Record<string, string | boolean | null> = {
    character_id: character.id,
    category,
    title,
    description: built ? built.description : String(formData.get("description") ?? "").trim() || null,
    target_frequency: String(formData.get("target_frequency") ?? "").trim() || null,
    is_long_term: longTerm,
    period_start: periodStart || null,
    period_end: periodEnd || null,
    due_on: dueOn || null,
  };
  if (parentId) row.parent_id = parentId;
  const markedDone = formData.get("marked_done") === "on";
  if (mental) {
    row.is_active = active;
    row.marked_done = markedDone;
    for (const check of CMART_CHECKS) row[check.id] = flags[check.id] === true;
  }
  const { error: insertError } = await supabase.from("goals").insert(row);
  const message = dbError(insertError);
  if (message) return { error: message };
  touch();
  return { ok: true };
}

async function goalStillEditable(supabase: NonNullable<Awaited<ReturnType<typeof actionClient>>["supabase"]>, goalId: string, characterId: string) {
  const { data: goal } = await supabase
    .from("goals")
    .select("id")
    .eq("id", goalId)
    .eq("character_id", characterId)
    .maybeSingle();
  if (!goal) return "That goal is not yours.";
  const { data: logs } = await supabase.from("goal_logs").select("status, points_awarded").eq("goal_id", goalId);
  if ((logs ?? []).some((log) => Number(log.points_awarded) > 0 || log.status === "awarded" || log.status === "bonus")) {
    return "A trainer has already confirmed this goal.";
  }
  const { data: rewards, error: rewardError } = await supabase.from("goal_rewards").select("status").eq("goal_id", goalId);
  if (!rewardError && (rewards ?? []).some((reward) => reward.status === "recorded")) {
    return "A trainer has already confirmed this goal.";
  }
  return null;
}

export async function updateGoal(formData: FormData): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const { data: character } = await supabase.from("characters").select("id").eq("user_id", user.id).maybeSingle();
  if (!character) return { error: "Create a character first." };
  const goalId = String(formData.get("goal_id") ?? "");
  const locked = await goalStillEditable(supabase, goalId, character.id);
  if (locked) return { error: locked };
  const category = String(formData.get("category") ?? "");
  const mental = mentalCategory(category);
  const shaped = mental && cmartFieldsPresent(formData);
  const answers = shaped ? readCmartAnswers(formData) : null;
  const built = answers ? goalFromAnswers(answers) : null;
  const title = (built ? built.title : String(formData.get("title") ?? "")).trim();
  if (!title) return { error: shaped ? "Write what you will do." : "Write the goal." };
  const flags = flagsFromAnswers(answers ?? emptyCmartAnswers());
  const { data: config } = await supabase.from("scoring_config").select("mental_goal_cmart").eq("id", 1).maybeSingle();
  const required = cmartRequired(config?.mental_goal_cmart);
  const { data: existing } = await supabase.from("goals").select("id, title, category").eq("character_id", character.id);
  if (duplicateGoalTitle(existing ?? [], category, title, goalId)) {
    return { error: "You already have that goal for this stat." };
  }
  const patch: Record<string, string | boolean | null> = {
    category,
    title,
    description: built ? built.description : String(formData.get("description") ?? "").trim() || null,
  };
  if (mental) {
    const complete = !required || cmartComplete(flags);
    patch.is_active = complete;
    patch.marked_done = formData.get("marked_done") === "on";
    for (const check of CMART_CHECKS) patch[check.id] = flags[check.id] === true;
  }
  const { error: updateError } = await supabase.from("goals").update(patch).eq("id", goalId).eq("character_id", character.id);
  const message = dbError(updateError);
  if (message) return { error: message };
  touch();
  return { ok: true };
}

export async function deleteGoal(formData: FormData): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  if (String(formData.get("confirm") ?? "") !== "yes") return { error: "Confirm the delete first." };
  const { data: character } = await supabase.from("characters").select("id").eq("user_id", user.id).maybeSingle();
  if (!character) return { error: "Create a character first." };
  const goalId = String(formData.get("goal_id") ?? "");
  const locked = await goalStillEditable(supabase, goalId, character.id);
  if (locked) return { error: locked };
  const { error: deleteError } = await supabase.from("goals").delete().eq("id", goalId).eq("character_id", character.id);
  const message = dbError(deleteError);
  if (message) return { error: message };
  touch();
  return { ok: true };
}

export async function chooseConstitutionGoal(formData: FormData): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const optionId = String(formData.get("option_id") ?? "").trim();
  if (!/^[a-z0-9_]+$/.test(optionId)) return { error: "Choose a Constitution goal." };
  const { error: updateError } = await supabase
    .from("characters")
    .update({ constitution_goal_id: optionId })
    .eq("user_id", user.id);
  const message = dbError(updateError);
  if (message) return { error: message };
  touch();
  return { ok: true };
}

/** Marks this week and logs it through the same Growth path as any other goal. */
export async function markConstitutionGoalWeek(formData: FormData): Promise<ActionResult> {
  void formData;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { data, error: rpcError } = await supabase.rpc("log_constitution_week");
  const message = dbError(rpcError);
  if (message) return { error: message };
  touch();
  return { impact: asImpact(data) };
}

/** Finishes a short-term step. Does not call log_activity, so nothing is granted. */
export async function completeShortTermGoal(formData: FormData): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const { data: mine } = await supabase.from("characters").select("id, level").eq("user_id", user.id).maybeSingle();
  if (!mine) return { error: "Create a character first." };
  if (mine.level !== 3) return { error: "Long-term goals toward level 4 are for level 3." };
  const goalId = String(formData.get("goal_id") ?? "");
  const { data, error: updateError } = await supabase
    .from("goals")
    .update({ completed_at: new Date().toISOString() })
    .eq("id", goalId)
    .not("parent_id", "is", null)
    .is("completed_at", null)
    .select("id")
    .maybeSingle();
  const message = dbError(updateError);
  if (message) return { error: message };
  if (!data) return { error: "That step is already finished, or it is not a short-term step." };
  touch();
  return { ok: true };
}

/** Staff record the buff and the story. The player already finished the step. */
export async function recordGoalReward(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("approver");
  if (denied) return denied;
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const rewardId = String(formData.get("reward_id") ?? "");
  const choice = String(formData.get("buff_id") ?? "");
  const other = String(formData.get("buff_other") ?? "").trim();
  const story = String(formData.get("story_reward") ?? "").trim();
  if (!story) return { error: "Write the story reward." };
  const patch: Record<string, string | null> = {
    story_reward: story,
    status: "recorded",
    recorded_by: user.id,
    recorded_at: new Date().toISOString(),
    buff_id: null,
    buff_other: null,
  };
  if (choice === "other") {
    if (!other) return { error: "Name the other buff." };
    patch.buff_other = other;
  } else if (choice) {
    patch.buff_id = choice;
  } else {
    return { error: "Choose a buff." };
  }
  const { error: updateError } = await supabase.from("goal_rewards").update(patch).eq("id", rewardId).eq("status", "ready");
  const message = dbError(updateError);
  if (message) return { error: message };
  touch();
  return { ok: true };
}

/** Schedule table attendance. Only on that session's date. The weekly Friday check-in is a different action. */
export async function markAttendance(formData: FormData): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const sessionId = String(formData.get("session_id") ?? "");
  const { data: session } = await supabase
    .from("sessions")
    .select("session_date, squad_id")
    .eq("id", sessionId)
    .maybeSingle();
  const { data: today } = await supabase.rpc("company_today");
  const sessionDay = String(session?.session_date ?? "").slice(0, 10);
  const companyDay = typeof today === "string" ? today.slice(0, 10) : "";
  if (!sessionDay || sessionDay !== companyDay) {
    return { error: "Attendance opens on the day of that session." };
  }
  if (session?.squad_id) {
    const { data: character } = await supabase
      .from("characters")
      .select("squad_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!character?.squad_id || character.squad_id !== session.squad_id) {
      return { error: "That table is for another squad." };
    }
  }
  return checkIn(formData);
}

export async function checkIn(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { data, error: rpcError } = await supabase.rpc("log_activity", {
    p_kind: "checkin",
    p_payload: { session_id: String(formData.get("session_id") ?? "") },
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  revalidatePath("/missions");
  return { impact: asImpact(data) };
}

export async function logObjective(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const blocked = manualProgressBlocked(String(formData.get("confirm") ?? ""));
  if (blocked) return { error: blocked };
  const { data, error: rpcError } = await supabase.rpc("log_objective_progress", {
    p_objective_id: String(formData.get("objective_id") ?? ""),
    p_amount: Number(formData.get("amount") ?? 1),
    p_note: String(formData.get("note") ?? "") || null,
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  await scheduleDiscordProgress(supabase, {
    kind: "objective",
    objectiveId: String(formData.get("objective_id") ?? ""),
    amount: Number(formData.get("amount") ?? 1),
  });
  revalidatePath("/squad");
  revalidatePath("/missions");
  return { impact: asImpact({ objective_progress: data, status: "none", points_delta: 0 }) };
}

export async function saveDice(formData: FormData): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const { data: character } = await supabase.from("characters").select("id").eq("user_id", user.id).maybeSingle();
  if (!character) return { error: "Create a character before saving a roll." };
  const { error: insertError } = await supabase.from("dice_rolls").insert({
    character_id: character.id,
    expression: String(formData.get("expression") ?? ""),
    result: Number(formData.get("result")),
    detail: {
      rolls: String(formData.get("rolls") ?? ""),
      mode: String(formData.get("mode") ?? "normal"),
    },
  });
  const message = dbError(insertError);
  if (message) return { error: message };
  return { ok: true };
}
