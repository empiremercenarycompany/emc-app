import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { currentWeekEnd, currentWeekStart } from "@/lib/rules/dates";
import {
  detectCrossedMilestone,
  formatMilestoneCelebration,
  formatMonthlyChallengeTotal,
  formatMonthlyScoreboardEmbed,
  formatSquadWorkoutReport,
  MONTHLY_SCOREBOARD_MARKER,
  MONTHLY_SCOREBOARD_TITLE,
  plainDiscordLabel,
  renderProgressBar,
  type DiscordChallengeLine,
  type DiscordScoreboardEmbed,
  type DiscordSquadChallengeGroup,
} from "@/lib/rules/discord";
import { weekWorkoutCount } from "@/lib/rules/week-workouts";
import { createClientWithAccessToken } from "@/lib/supabase/server";

/** Bound the Discord POST so a dead channel cannot stall the after() job. */
export const DISCORD_PROGRESS_TIMEOUT_MS = 4000;

/** Identical bot posts inside this window are treated as a duplicate submit. */
export const DISCORD_DUPLICATE_WINDOW_MS = 5 * 60 * 1000;

const DISCORD_API = "https://discord.com/api/v10/channels";
const RECENT_MESSAGE_LIMIT = 25;

/** Known squad aliases so CCC / RBM still match the full training-log slugs. */
const SQUAD_ALIAS_GROUPS = [
  ["ccc", "cold-cut", "cold-cut-crew"],
  ["rbm", "red-bull", "red-bull-monster"],
  ["mid-saturday"],
] as const;

export type DiscordProgressEvent =
  | {
      kind: "workout";
      type?: string | null;
      libraryWorkoutId?: string | null;
      objectiveId?: string | null;
      delta?: number | null;
    }
  | { kind: "lifting" }
  | { kind: "objective"; objectiveId: string; amount: number }
  | { kind: "checkin" };

export { detectCrossedMilestone, renderProgressBar, MONTHLY_SCOREBOARD_TITLE };

export type DiscordProgressConfig = {
  token: string;
  channelId: string;
};

export type DiscordProgressRouting = {
  token: string;
  monthlyChannelId: string | null;
  squadChannels: Record<string, string>;
};

export type DiscordProgressSnapshot = {
  characterName: string;
  squadName: string | null;
  logged: string;
  weekWorkouts: number;
  squadChallenges: DiscordChallengeLine[];
  squadChallengeGroups: DiscordSquadChallengeGroup[];
  companyChallenges: DiscordChallengeLine[];
};

type ChallengeRow = {
  id?: string | null;
  title?: string | null;
  current_value?: number | null;
  target_value?: number | null;
  unit?: string | null;
};

type DiscordChannelMessage = {
  id?: string | null;
  content?: string | null;
  timestamp?: string | null;
  author?: { bot?: boolean | null } | null;
  embeds?: { title?: string | null; footer?: { text?: string | null } | null }[] | null;
};

type ScoreboardLookup = {
  id: string | null;
  pinned: boolean;
  lookupOk: boolean;
};

type MissionRow = {
  title?: string | null;
  squad_id?: string | null;
  status?: string | null;
  objectives?: ChallengeRow[] | null;
};

type SquadRow = {
  id?: string | null;
  name?: string | null;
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

/** Lowercase slug used to match squad names against DISCORD_SQUAD_CHANNELS_JSON keys. */
export function normalizeSquadKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function squadSpaced(value: string): string {
  return normalizeSquadKey(value).replace(/-/g, " ");
}

function expandSquadKeys(name: string): Set<string> {
  const slug = normalizeSquadKey(name);
  const keys = new Set<string>();
  if (slug) keys.add(slug);
  for (const group of SQUAD_ALIAS_GROUPS) {
    const hit = group.some((alias) => slug === alias || squadSpaced(slug).includes(squadSpaced(alias)));
    if (hit) {
      for (const alias of group) keys.add(alias);
    }
  }
  return keys;
}

/**
 * Parse DISCORD_SQUAD_CHANNELS_JSON. Invalid JSON or a non-object is treated as
 * empty so a bad env value cannot throw or post to the wrong channel.
 */
export function parseSquadChannelsJson(raw: string | undefined): Record<string, string> {
  if (!raw?.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const channels: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const channelId = typeof value === "number" && Number.isFinite(value) ? String(value) : typeof value === "string" ? value.trim() : "";
      if (key.trim() && channelId) channels[key] = channelId;
    }
    return channels;
  } catch {
    return {};
  }
}

/**
 * Match a squad name to a training-log channel. Case-insensitive on slug/name,
 * with substring matches such as "cold cut", "mid saturday", "red bull" / "rbm".
 */
export function resolveSquadChannelId(
  squadName: string | null | undefined,
  squadChannels: Record<string, string>,
): string | null {
  if (!squadName?.trim()) return null;
  const entries = Object.entries(squadChannels);
  if (entries.length === 0) return null;

  const squadKeys = expandSquadKeys(squadName);
  const squadPhrases = [...squadKeys].map(squadSpaced).filter(Boolean);

  for (const [rawKey, channelId] of entries) {
    const keySlug = normalizeSquadKey(rawKey);
    if (keySlug && squadKeys.has(keySlug)) return channelId;
  }

  let best: { length: number; channelId: string } | null = null;
  for (const [rawKey, channelId] of entries) {
    const keyPhrase = squadSpaced(rawKey);
    if (!keyPhrase) continue;
    const keyAliases = expandSquadKeys(rawKey);
    const keyPhrases = [...keyAliases].map(squadSpaced).filter(Boolean);
    const hit = squadPhrases.some((squadPhrase) =>
      keyPhrases.some((phrase) => squadPhrase === phrase || squadPhrase.includes(phrase)),
    );
    if (hit && (!best || keyPhrase.length > best.length)) {
      best = { length: keyPhrase.length, channelId };
    }
  }
  return best?.channelId ?? null;
}

function monthlyChannelIdFromEnv(env: Record<string, string | undefined>): string | null {
  const monthly = env.DISCORD_MONTHLY_CHALLENGE_CHANNEL_ID?.trim() ?? "";
  if (monthly) return monthly;
  const legacy = env.DISCORD_PROGRESS_CHANNEL_ID?.trim() ?? "";
  return legacy || null;
}

/**
 * Flag and bot token must be present. Squad channels and the monthly channel
 * can be configured independently; missing both is a no-op.
 */
export function discordProgressRouting(
  env: Record<string, string | undefined> = process.env,
): DiscordProgressRouting | null {
  if (!discordProgressEnabled(env)) return null;
  const token = env.DISCORD_BOT_TOKEN?.trim() ?? "";
  if (!token) return null;
  const monthlyChannelId = monthlyChannelIdFromEnv(env);
  const squadChannels = parseSquadChannelsJson(env.DISCORD_SQUAD_CHANNELS_JSON);
  if (!monthlyChannelId && Object.keys(squadChannels).length === 0) return null;
  return { token, monthlyChannelId, squadChannels };
}

/**
 * Back-compat helper: monthly channel only. Prefer discordProgressRouting.
 * Flag, bot token, and a monthly/legacy channel must all be present.
 */
export function discordProgressConfig(
  env: Record<string, string | undefined> = process.env,
): DiscordProgressConfig | null {
  const routing = discordProgressRouting(env);
  if (!routing?.monthlyChannelId) return null;
  return { token: routing.token, channelId: routing.monthlyChannelId };
}

export function discordProgressPayload(content: string): {
  content: string;
  allowed_mentions: { parse: [] };
} {
  return { content, allowed_mentions: { parse: [] } };
}

export function discordScoreboardPayload(embed: DiscordScoreboardEmbed): {
  embeds: DiscordScoreboardEmbed[];
  allowed_mentions: { parse: [] };
} {
  return { embeds: [embed], allowed_mentions: { parse: [] } };
}

function discordAuthHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bot ${token}`,
    "Content-Type": "application/json",
  };
}

function isTimeoutError(error: unknown): boolean {
  return (
    (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) ||
    (typeof error === "object" && error !== null && "name" in error && (error as { name: string }).name === "TimeoutError")
  );
}

async function discordRequest(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
): Promise<Response | null> {
  try {
    return await fetchImpl(url, {
      ...init,
      signal: AbortSignal.timeout(DISCORD_PROGRESS_TIMEOUT_MS),
    });
  } catch (error) {
    logProgress("failed", isTimeoutError(error) ? "timeout" : "network");
    return null;
  }
}

function channelMessages(payload: unknown): DiscordChannelMessage[] {
  if (Array.isArray(payload)) return payload as DiscordChannelMessage[];
  if (payload && typeof payload === "object" && Array.isArray((payload as { items?: unknown }).items)) {
    return ((payload as { items: { message?: DiscordChannelMessage }[] }).items ?? []).map(
      (item) => item.message ?? (item as DiscordChannelMessage),
    );
  }
  return [];
}

function normalizedLabel(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

/** Match current and previous scoreboard posts by title, footer marker, or legacy text. */
export function isMonthlyScoreboardMessage(message: DiscordChannelMessage | null | undefined): boolean {
  if (!message || message.author?.bot !== true) return false;
  const title = normalizedLabel(MONTHLY_SCOREBOARD_TITLE);
  const marker = normalizedLabel(MONTHLY_SCOREBOARD_MARKER);
  for (const embed of message.embeds ?? []) {
    if (normalizedLabel(embed?.title) === title) return true;
    if (normalizedLabel(embed?.footer?.text).includes(marker)) return true;
  }
  const content = (message.content ?? "").trim();
  return content === MONTHLY_SCOREBOARD_TITLE || content.startsWith(`${MONTHLY_SCOREBOARD_TITLE}\n`);
}

export function findScoreboardMessageId(payload: unknown): string | null {
  for (const message of channelMessages(payload)) {
    if (isMonthlyScoreboardMessage(message) && typeof message.id === "string" && message.id) return message.id;
  }
  return null;
}

export function findPinnedScoreboardId(payload: unknown): string | null {
  return findScoreboardMessageId(payload);
}

function messageAgeMs(timestamp: string | null | undefined, now: number): number | null {
  if (!timestamp) return null;
  const parsed = Date.parse(timestamp);
  return Number.isFinite(parsed) ? now - parsed : null;
}

/** True when the bot already posted this exact training-log line a few minutes ago. */
export function recentIdenticalBotMessage(
  payload: unknown,
  content: string,
  now = Date.now(),
  windowMs = DISCORD_DUPLICATE_WINDOW_MS,
): boolean {
  const expected = content.trim();
  if (!expected) return false;
  for (const message of channelMessages(payload)) {
    if (message.author?.bot !== true) continue;
    if ((message.content ?? "").trim() !== expected) continue;
    const age = messageAgeMs(message.timestamp, now);
    if (age == null || (age >= 0 && age <= windowMs)) return true;
  }
  return false;
}

function isUnknownMessage(status: number, payload: unknown): boolean {
  if (status !== 404) return false;
  if (!payload || typeof payload !== "object") return true;
  const code = (payload as { code?: unknown }).code;
  return code == null || code === 10008;
}

function isTransientDiscordStatus(status: number): boolean {
  return status === 429 || status >= 500;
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
    id: typeof objective.id === "string" ? objective.id : undefined,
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
  if (event.kind === "lifting") return "logged a lifting session";
  if (event.kind === "checkin") return "filed a weekly check-in";
  if (event.kind === "objective") {
    const amount = Number.isFinite(event.amount) ? Math.max(1, Math.trunc(event.amount)) : 1;
    const title = extras.objectiveTitle ? plainDiscordLabel(extras.objectiveTitle, "a challenge") : "a challenge";
    return `added +${amount} to ${title}`;
  }
  if (extras.libraryTitle) return `logged ${plainDiscordLabel(extras.libraryTitle, "a drill")}`;
  const type = event.type?.trim();
  if (type) return `logged a ${plainDiscordLabel(type, "workout")} workout`;
  return "logged a workout";
}

function objectiveProgressDelta(event: DiscordProgressEvent): { objectiveId: string; delta: number } | null {
  if (event.kind === "objective") {
    const delta = Number.isFinite(event.amount) ? Math.trunc(event.amount) : 0;
    if (!event.objectiveId || delta <= 0) return null;
    return { objectiveId: event.objectiveId, delta };
  }
  if (event.kind === "workout" && event.objectiveId) {
    const delta = event.delta == null ? 1 : Number.isFinite(event.delta) ? Math.trunc(event.delta) : 0;
    if (delta <= 0) return null;
    return { objectiveId: event.objectiveId, delta };
  }
  return null;
}

function findChallengeById(snapshot: DiscordProgressSnapshot, objectiveId: string): DiscordChallengeLine | null {
  const lines = [
    ...snapshot.companyChallenges,
    ...snapshot.squadChallengeGroups.flatMap((group) => group.challenges),
  ];
  return lines.find((line) => line.id === objectiveId) ?? null;
}

function isSquadWorkoutEvent(event: DiscordProgressEvent): boolean {
  return event.kind === "workout" || event.kind === "lifting" || event.kind === "checkin";
}

/**
 * Reads only what the signed-in member's client can already see.
 * Character name comes from `characters.name`. Workout notes, emails, and
 * profile names are never selected.
 */
export async function loadDiscordProgressSnapshot(
  supabase: SupabaseClient,
  userId: string,
  event: DiscordProgressEvent,
): Promise<DiscordProgressSnapshot | null> {
  const { data: character } = await supabase
    .from("characters")
    .select("id, name, squad_id, guild_id")
    .eq("user_id", userId)
    .maybeSingle();
  const characterName = typeof character?.name === "string" ? character.name.trim() : "";
  if (!character?.id || !characterName) return null;

  const squadNameById = new Map<string, string>();
  const { data: squadRows } = await supabase.from("squads").select("id, name");
  for (const squad of (squadRows ?? []) as SquadRow[]) {
    if (typeof squad.id === "string" && typeof squad.name === "string" && squad.name.trim()) {
      squadNameById.set(squad.id, squad.name.trim());
    }
  }

  let squadName: string | null = null;
  if (character.squad_id) {
    squadName = squadNameById.get(character.squad_id) ?? null;
    if (!squadName) {
      const { data: squad } = await supabase.from("squads").select("name").eq("id", character.squad_id).maybeSingle();
      squadName = typeof squad?.name === "string" && squad.name.trim() ? squad.name.trim() : null;
    }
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
  const progressObjectiveId =
    event.kind === "objective" ? event.objectiveId : event.kind === "workout" ? event.objectiveId : null;
  if (progressObjectiveId) {
    const { data: objective } = await supabase
      .from("objectives")
      .select("title")
      .eq("id", progressObjectiveId)
      .maybeSingle();
    objectiveTitle = typeof objective?.title === "string" ? objective.title : null;
  }

  const squadChallenges: DiscordChallengeLine[] = [];
  const squadChallengeGroups: DiscordSquadChallengeGroup[] = [];
  const companyChallenges: DiscordChallengeLine[] = [];
  if (character.guild_id) {
    const { data: missions } = await supabase
      .from("missions")
      .select("id, title, squad_id, status, objectives(id, title, current_value, target_value, unit)")
      .eq("guild_id", character.guild_id)
      .eq("status", "active");
    const groups = new Map<string, DiscordSquadChallengeGroup>();
    for (const mission of (missions ?? []) as MissionRow[]) {
      if (mission.status && mission.status !== "active") continue;
      const lines = challengeLines(mission);
      if (mission.squad_id == null) {
        companyChallenges.push(...lines);
        continue;
      }
      const groupName = squadNameById.get(mission.squad_id) ?? "Squad";
      const existing = groups.get(mission.squad_id);
      if (existing) existing.challenges.push(...lines);
      else groups.set(mission.squad_id, { squadName: groupName, challenges: [...lines] });
      if (character.squad_id && mission.squad_id === character.squad_id) squadChallenges.push(...lines);
    }
    squadChallengeGroups.push(...groups.values());
  }

  return {
    characterName,
    squadName,
    logged: loggedSummary(event, { libraryTitle, objectiveTitle }),
    weekWorkouts,
    squadChallenges,
    squadChallengeGroups,
    companyChallenges,
  };
}

/** Combined post kept for callers that still want the original single-channel copy. */
export async function loadDiscordProgressPost(
  supabase: SupabaseClient,
  userId: string,
  event: DiscordProgressEvent,
): Promise<string | null> {
  const snapshot = await loadDiscordProgressSnapshot(supabase, userId, event);
  if (!snapshot) return null;
  return formatMonthlyChallengeTotal({
    characterName: snapshot.characterName,
    squadName: snapshot.squadName,
    logged: snapshot.logged,
    squadChallengeGroups: snapshot.squadChallengeGroups,
    companyChallenges: snapshot.companyChallenges,
  });
}

const recentChannelPosts = new Map<string, number>();
const scoreboardLocks = new Map<string, Promise<void>>();

function recentPostKey(channelId: string, content: string): string {
  return `${channelId}\n${content}`;
}

function rememberChannelPost(channelId: string, content: string, now = Date.now()): void {
  recentChannelPosts.set(recentPostKey(channelId, content), now);
}

function recentlyPostedInProcess(channelId: string, content: string, now = Date.now()): boolean {
  const postedAt = recentChannelPosts.get(recentPostKey(channelId, content));
  return postedAt != null && now - postedAt <= DISCORD_DUPLICATE_WINDOW_MS;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function fetchChannelJson(
  url: string,
  config: DiscordProgressConfig,
  fetchImpl: typeof fetch,
): Promise<{ ok: boolean; status: number | null; payload: unknown }> {
  const response = await discordRequest(url, { method: "GET", headers: discordAuthHeaders(config.token) }, fetchImpl);
  if (!response) return { ok: false, status: null, payload: null };
  if (!response.ok) {
    logProgress("failed", response.status);
    return { ok: false, status: response.status, payload: null };
  }
  return { ok: true, status: response.status, payload: await readJson(response) };
}

async function loadPinnedScoreboard(
  config: DiscordProgressConfig,
  fetchImpl: typeof fetch,
): Promise<ScoreboardLookup> {
  const channelPath = `${DISCORD_API}/${encodeURIComponent(config.channelId)}`;
  const current = await fetchChannelJson(`${channelPath}/messages/pins`, config, fetchImpl);
  if (current.ok) {
    return { id: findScoreboardMessageId(current.payload), pinned: true, lookupOk: true };
  }
  const legacy = await fetchChannelJson(`${channelPath}/pins`, config, fetchImpl);
  if (legacy.ok) {
    return { id: findScoreboardMessageId(legacy.payload), pinned: true, lookupOk: true };
  }
  return { id: null, pinned: false, lookupOk: false };
}

async function loadRecentScoreboard(
  config: DiscordProgressConfig,
  fetchImpl: typeof fetch,
): Promise<ScoreboardLookup> {
  const recent = await fetchChannelJson(
    `${DISCORD_API}/${encodeURIComponent(config.channelId)}/messages?limit=${RECENT_MESSAGE_LIMIT}`,
    config,
    fetchImpl,
  );
  if (!recent.ok) return { id: null, pinned: false, lookupOk: false };
  return { id: findScoreboardMessageId(recent.payload), pinned: false, lookupOk: true };
}

async function channelHasRecentDuplicate(
  content: string,
  config: DiscordProgressConfig,
  fetchImpl: typeof fetch,
): Promise<boolean> {
  if (recentlyPostedInProcess(config.channelId, content)) return true;
  const recent = await fetchChannelJson(
    `${DISCORD_API}/${encodeURIComponent(config.channelId)}/messages?limit=${RECENT_MESSAGE_LIMIT}`,
    config,
    fetchImpl,
  );
  if (!recent.ok) return false;
  return recentIdenticalBotMessage(recent.payload, content);
}

export function resetDiscordProgressMemory(): void {
  recentChannelPosts.clear();
}

export async function postDiscordProgress(
  content: string,
  config: DiscordProgressConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  if (await channelHasRecentDuplicate(content, config, fetchImpl)) {
    logProgress("skipped", "duplicate");
    return;
  }
  const payload = discordProgressPayload(content);
  const response = await discordRequest(
    `${DISCORD_API}/${encodeURIComponent(config.channelId)}/messages`,
    {
      method: "POST",
      headers: discordAuthHeaders(config.token),
      body: JSON.stringify(payload),
    },
    fetchImpl,
  );
  if (!response) return;
  if (!response.ok) {
    logProgress("failed", response.status);
    return;
  }
  rememberChannelPost(config.channelId, content);
  logProgress("sent");
}

async function pinDiscordMessage(
  config: DiscordProgressConfig,
  messageId: string,
  fetchImpl: typeof fetch,
): Promise<void> {
  const channelPath = `${DISCORD_API}/${encodeURIComponent(config.channelId)}`;
  const current = await discordRequest(
    `${channelPath}/messages/pins/${encodeURIComponent(messageId)}`,
    {
      method: "PUT",
      headers: discordAuthHeaders(config.token),
    },
    fetchImpl,
  );
  if (current?.ok) return;
  const legacy = await discordRequest(
    `${channelPath}/pins/${encodeURIComponent(messageId)}`,
    {
      method: "PUT",
      headers: discordAuthHeaders(config.token),
    },
    fetchImpl,
  );
  if (!legacy) return;
  if (!legacy.ok) {
    logProgress("failed", current?.status ?? legacy.status);
  }
}

async function patchScoreboardMessage(
  embed: DiscordScoreboardEmbed,
  config: DiscordProgressConfig,
  messageId: string,
  fetchImpl: typeof fetch,
): Promise<"patched" | "missing" | "failed"> {
  const patchResponse = await discordRequest(
    `${DISCORD_API}/${encodeURIComponent(config.channelId)}/messages/${encodeURIComponent(messageId)}`,
    {
      method: "PATCH",
      headers: discordAuthHeaders(config.token),
      body: JSON.stringify(discordScoreboardPayload(embed)),
    },
    fetchImpl,
  );
  if (!patchResponse) return "failed";
  if (patchResponse.ok) {
    logProgress("sent");
    return "patched";
  }
  const payload = await readJson(patchResponse);
  logProgress("failed", patchResponse.status);
  if (isUnknownMessage(patchResponse.status, payload)) return "missing";
  if (isTransientDiscordStatus(patchResponse.status)) return "failed";
  return "failed";
}

async function postNewScoreboard(
  embed: DiscordScoreboardEmbed,
  config: DiscordProgressConfig,
  fetchImpl: typeof fetch,
): Promise<void> {
  const postResponse = await discordRequest(
    `${DISCORD_API}/${encodeURIComponent(config.channelId)}/messages`,
    {
      method: "POST",
      headers: discordAuthHeaders(config.token),
      body: JSON.stringify(discordScoreboardPayload(embed)),
    },
    fetchImpl,
  );
  if (!postResponse) return;
  if (!postResponse.ok) {
    logProgress("failed", postResponse.status);
    return;
  }

  let messageId: string | null = null;
  const created = await readJson(postResponse);
  if (created && typeof created === "object" && typeof (created as { id?: unknown }).id === "string") {
    messageId = (created as { id: string }).id;
  }
  logProgress("sent");
  if (messageId) await pinDiscordMessage(config, messageId, fetchImpl);
}

async function withScoreboardLock(channelId: string, work: () => Promise<void>): Promise<void> {
  const previous = scoreboardLocks.get(channelId) ?? Promise.resolve();
  let release: () => void = () => {};
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  scoreboardLocks.set(
    channelId,
    previous.then(
      () => current,
      () => current,
    ),
  );
  await previous.catch(() => {});
  try {
    await work();
  } finally {
    release();
  }
}

/**
 * Edit the existing bot scoreboard in place. Pins are checked first, then the
 * latest channel messages. A new embed is posted only when none exists.
 * Transient PATCH failures never fall back to a duplicate POST.
 */
export async function upsertMonthlyScoreboard(
  embed: DiscordScoreboardEmbed,
  config: DiscordProgressConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  await withScoreboardLock(config.channelId, async () => {
    const pinned = await loadPinnedScoreboard(config, fetchImpl);
    if (pinned.id) {
      const patched = await patchScoreboardMessage(embed, config, pinned.id, fetchImpl);
      if (patched === "patched" || patched === "failed") return;
    }

    const recent = await loadRecentScoreboard(config, fetchImpl);
    if (recent.id && recent.id !== pinned.id) {
      const patched = await patchScoreboardMessage(embed, config, recent.id, fetchImpl);
      if (patched === "patched") {
        await pinDiscordMessage(config, recent.id, fetchImpl);
        return;
      }
      if (patched !== "missing") return;
    } else if (!recent.lookupOk) {
      return;
    }

    await postNewScoreboard(embed, config, fetchImpl);
  });
}

async function postMilestoneCelebration(
  content: string,
  config: DiscordProgressConfig,
  fetchImpl: typeof fetch,
): Promise<void> {
  await postDiscordProgress(content, config, fetchImpl);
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
    const routing = discordProgressRouting(env);
    if (!routing) return;
    const snapshot = await loadDiscordProgressSnapshot(supabase, userId, event);
    if (!snapshot) {
      logProgress("skipped", "no_character");
      return;
    }

    const posts: Promise<void>[] = [];

    if (isSquadWorkoutEvent(event)) {
      const squadChannelId = resolveSquadChannelId(snapshot.squadName, routing.squadChannels);
      if (squadChannelId) {
        const squadConfig = { token: routing.token, channelId: squadChannelId };
        const squadContent = formatSquadWorkoutReport({
          characterName: snapshot.characterName,
          logged: snapshot.logged,
          weekWorkouts: snapshot.weekWorkouts,
          squadChallenges: snapshot.squadChallenges,
        });
        if (await channelHasRecentDuplicate(squadContent, squadConfig, fetchImpl)) {
          logProgress("skipped", "duplicate");
          return;
        }
        posts.push(postDiscordProgress(squadContent, squadConfig, fetchImpl));
      } else {
        logProgress("skipped", snapshot.squadName ? "no_squad_channel" : "no_squad");
      }
    }

    if (routing.monthlyChannelId) {
      const monthlyConfig = { token: routing.token, channelId: routing.monthlyChannelId };
      posts.push(
        upsertMonthlyScoreboard(
          formatMonthlyScoreboardEmbed({
            characterName: snapshot.characterName,
            squadName: snapshot.squadName,
            logged: snapshot.logged,
            squadChallengeGroups: snapshot.squadChallengeGroups,
            companyChallenges: snapshot.companyChallenges,
          }),
          monthlyConfig,
          fetchImpl,
        ),
      );

      const progress = objectiveProgressDelta(event);
      if (progress) {
        const challenge = findChallengeById(snapshot, progress.objectiveId);
        const milestone = challenge
          ? detectCrossedMilestone(challenge.current, challenge.target, progress.delta)
          : null;
        if (challenge && milestone) {
          posts.push(
            postMilestoneCelebration(
              formatMilestoneCelebration({
                title: challenge.title,
                current: challenge.current,
                target: challenge.target,
                unit: challenge.unit,
                milestone,
              }),
              monthlyConfig,
              fetchImpl,
            ),
          );
        }
      }
    }

    await Promise.all(posts);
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
    if (!discordProgressRouting()) return;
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
