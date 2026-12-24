import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { currentWeekEnd, currentWeekStart } from "@/lib/rules/dates";
import {
  formatProgressPost,
  plainDiscordLabel,
  type DiscordChallengeLine,
} from "@/lib/rules/discord";
import { weekWorkoutCount } from "@/lib/rules/week-workouts";
import { createClientWithAccessToken } from "@/lib/supabase/server";

/** Bound the Discord POST so a dead channel cannot stall the after() job. */
export const DISCORD_PROGRESS_TIMEOUT_MS = 4000;

const DISCORD_API = "https://discord.com/api/v10/channels";

export type DiscordProgressEvent =
  | { kind: "workout"; type?: string | null; libraryWorkoutId?: string | null }
  | { kind: "lifting" }
  | { kind: "objective"; objectiveId: string; amount: number }
  | { kind: "checkin" };

export type DiscordProgressConfig = {
  token: string;
  channelId: string;
};

type ChallengeRow = {
  title?: string | null;
  current_value?: number | null;
  target_value?: number | null;
  unit?: string | null;
};

type MissionRow = {
  title?: string | null;
  squad_id?: string | null;
  status?: string | null;
  objectives?: ChallengeRow[] | null;
};

function logProgress(status: "sent" | "failed" | "skipped", code?: string | number | null) {
  const line = JSON.stringify(code == null ? { status } : { status, code });
  if (status === "sent") console.info(line);
  else console.error(line);
}

/** Only the exact value true turns posting on. Unset stays off. */
export function discordProgressEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.DISCORD_PROGRESS_ENABLED === "true";
}

/** Flag, bot token, and channel must all be present. Missing any one is a no-op. */
export function discordProgressConfig(
  env: Record<string, string | undefined> = process.env,
): DiscordProgressConfig | null {
  if (!discordProgressEnabled(env)) return null;
  const token = env.DISCORD_BOT_TOKEN?.trim() ?? "";
  const channelId = env.DISCORD_PROGRESS_CHANNEL_ID?.trim() ?? "";
  if (!token || !channelId) return null;
  return { token, channelId };
}

export function discordProgressPayload(content: string): {
  content: string;
  allowed_mentions: { parse: [] };
} {
  return { content, allowed_mentions: { parse: [] } };
}

function asNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function challengeLines(mission: MissionRow): DiscordChallengeLine[] {
  const objectives = mission.objectives ?? [];
  if (objectives.length === 0) {
    return [
      {
        title: String(mission.title ?? "Challenge"),
        current: 0,
        target: null,
        unit: null,
      },
    ];
  }
  return objectives.map((objective) => ({
    title: String(objective.title ?? mission.title ?? "Challenge"),
    current: asNumber(objective.current_value),
    target: objective.target_value == null ? null : asNumber(objective.target_value),
    unit: objective.unit ?? null,
  }));
}

function loggedSummary(
  event: DiscordProgressEvent,
  extras: { libraryTitle?: string | null; objectiveTitle?: string | null },
): string {
  if (event.kind === "lifting") return "Logged a lifting session";
  if (event.kind === "checkin") return "Filed the weekly check-in";
  if (event.kind === "objective") {
    const amount = Number.isFinite(event.amount) ? Math.max(1, Math.trunc(event.amount)) : 1;
    const title = extras.objectiveTitle ? plainDiscordLabel(extras.objectiveTitle, "a challenge") : "a challenge";
    return `Added ${amount} to ${title}`;
  }
  if (extras.libraryTitle) return `Logged ${plainDiscordLabel(extras.libraryTitle, "a drill")}`;
  const type = event.type?.trim();
  if (type) return `Logged a ${plainDiscordLabel(type, "workout")} workout`;
  return "Logged a workout";
}

/**
 * Reads only what the signed-in member's client can already see.
 * Character name comes from `characters.name`. Workout notes, emails, and
 * profile names are never selected.
 */
export async function loadDiscordProgressPost(
  supabase: SupabaseClient,
  userId: string,
  event: DiscordProgressEvent,
): Promise<string | null> {
  const { data: character } = await supabase
    .from("characters")
    .select("id, name, squad_id, guild_id")
    .eq("user_id", userId)
    .maybeSingle();
  const characterName = typeof character?.name === "string" ? character.name.trim() : "";
  if (!character?.id || !characterName) return null;

  let squadName: string | null = null;
  if (character.squad_id) {
    const { data: squad } = await supabase.from("squads").select("name").eq("id", character.squad_id).maybeSingle();
    squadName = typeof squad?.name === "string" && squad.name.trim() ? squad.name.trim() : null;
  }

  const { data: todayValue } = await supabase.rpc("company_today");
  const today = typeof todayValue === "string" ? todayValue.slice(0, 10) : null;
  const weekStart = currentWeekStart(today);
  const weekEnd = currentWeekEnd(today);
  const { data: logs } = await supabase
    .from("workout_logs")
    .select("date")
    .eq("character_id", character.id)
    .gte("date", weekStart)
    .lte("date", weekEnd);
  const weekWorkouts = weekWorkoutCount(logs ?? [], today);

  let libraryTitle: string | null = null;
  if (event.kind === "workout" && event.libraryWorkoutId) {
    const { data: drill } = await supabase
      .from("workout_library")
      .select("title")
      .eq("id", event.libraryWorkoutId)
      .maybeSingle();
    libraryTitle = typeof drill?.title === "string" ? drill.title : null;
  }

  let objectiveTitle: string | null = null;
  if (event.kind === "objective" && event.objectiveId) {
    const { data: objective } = await supabase
      .from("objectives")
      .select("title")
      .eq("id", event.objectiveId)
      .maybeSingle();
    objectiveTitle = typeof objective?.title === "string" ? objective.title : null;
  }

  const squadChallenges: DiscordChallengeLine[] = [];
  const companyChallenges: DiscordChallengeLine[] = [];
  if (character.guild_id) {
    const { data: missions } = await supabase
      .from("missions")
      .select("id, title, squad_id, status, objectives(id, title, current_value, target_value, unit)")
      .eq("guild_id", character.guild_id)
      .eq("status", "active");
    for (const mission of (missions ?? []) as MissionRow[]) {
      if (mission.status && mission.status !== "active") continue;
      const lines = challengeLines(mission);
      if (mission.squad_id == null) companyChallenges.push(...lines);
      else if (character.squad_id && mission.squad_id === character.squad_id) squadChallenges.push(...lines);
    }
  }

  return formatProgressPost({
    characterName,
    squadName,
    logged: loggedSummary(event, { libraryTitle, objectiveTitle }),
    weekWorkouts,
    squadChallenges,
    companyChallenges,
  });
}

export async function postDiscordProgress(
  content: string,
  config: DiscordProgressConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const payload = discordProgressPayload(content);
  try {
    const response = await fetchImpl(`${DISCORD_API}/${encodeURIComponent(config.channelId)}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bot ${config.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(DISCORD_PROGRESS_TIMEOUT_MS),
    });
    if (!response.ok) {
      logProgress("failed", response.status);
      return;
    }
    logProgress("sent");
  } catch (error) {
    const timedOut =
      (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) ||
      (typeof error === "object" && error !== null && "name" in error && (error as { name: string }).name === "TimeoutError");
    logProgress("failed", timedOut ? "timeout" : "network");
  }
}

/** Load the member's progress and post it. Never throws. */
export async function notifyDiscordProgress(
  supabase: SupabaseClient,
  userId: string,
  event: DiscordProgressEvent,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  try {
    const config = discordProgressConfig(env);
    if (!config) return;
    const content = await loadDiscordProgressPost(supabase, userId, event);
    if (!content) {
      logProgress("skipped", "no_character");
      return;
    }
    await postDiscordProgress(content, config, fetchImpl);
  } catch {
    logProgress("failed", "notify");
  }
}

/**
 * After a successful log, post progress in `after()` so Discord cannot block
 * the save. The access token is read during the request because `after()`
 * cannot call cookies().
 */
export async function scheduleDiscordProgress(
  supabase: SupabaseClient,
  event: DiscordProgressEvent,
): Promise<void> {
  try {
    if (!discordProgressConfig()) return;
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) return;
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken =
      sessionData.session?.user.id === userId ? sessionData.session.access_token : null;
    after(async () => {
      try {
        if (!accessToken) {
          logProgress("skipped", "no_session");
          return;
        }
        const client = createClientWithAccessToken(accessToken);
        if (!client) {
          logProgress("skipped", "no_client");
          return;
        }
        await notifyDiscordProgress(client, userId, event);
      } catch {
        logProgress("failed", "after");
      }
    });
  } catch {
    logProgress("failed", "schedule");
  }
}
