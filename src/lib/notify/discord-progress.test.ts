import { readFileSync } from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatChallengeProgress,
  formatMonthlyChallengeTotal,
  formatProgressPost,
  formatSquadWorkoutReport,
  renderProgressBar,
} from "@/lib/rules/discord";
import {
  DISCORD_PROGRESS_TIMEOUT_MS,
  discordProgressConfig,
  discordProgressPayload,
  discordProgressRouting,
  discordScoreboardPayload,
  loadDiscordProgressPost,
  loadDiscordProgressSnapshot,
  notifyDiscordProgress,
  parseSquadChannelsJson,
  postDiscordProgress,
  recentIdenticalBotMessage,
  resetDiscordProgressMemory,
  resolveSquadChannelId,
  scheduleDiscordProgress,
  upsertMonthlyScoreboard,
} from "./discord-progress";

vi.mock("next/server", () => ({
  after: (task: () => unknown) => {
    void task();
  },
}));

vi.mock("@/lib/supabase/server", () => ({
  createClientWithAccessToken: vi.fn(() => ({ mocked: true })),
}));

const ROOT = path.resolve(__dirname, "../../..");

const SQUAD_CHANNELS = {
  "cold-cut-crew": "1481712936195067904",
  "mid-saturday": "1481712524427657247",
  "red-bull-monster": "1481712243858083850",
};

const MONTHLY_CHANNEL_ID = "2222222222222222222";
const LEGACY_CHANNEL_ID = "1234567890";
const SCOREBOARD_MESSAGE_ID = "9999999999999999999";

const ENABLED_ENV = {
  DISCORD_PROGRESS_ENABLED: "true",
  DISCORD_BOT_TOKEN: "test-bot-token",
  DISCORD_PROGRESS_CHANNEL_ID: LEGACY_CHANNEL_ID,
};

const DUAL_ENV = {
  DISCORD_PROGRESS_ENABLED: "true",
  DISCORD_BOT_TOKEN: "test-bot-token",
  DISCORD_MONTHLY_CHALLENGE_CHANNEL_ID: MONTHLY_CHANNEL_ID,
  DISCORD_SQUAD_CHANNELS_JSON: JSON.stringify(SQUAD_CHANNELS),
};

type QueryResult = { data: unknown; error: null };

function fakeClient(tables: Record<string, unknown>, rpc: Record<string, unknown> = { company_today: "2027-01-08" }) {
  const selected: Record<string, string[]> = {};
  const client = {
    selected,
    auth: {
      getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }),
      getSession: async () => ({
        data: { session: { access_token: "session-token", user: { id: "user-1" } } },
        error: null,
      }),
    },
    rpc: async (name: string) => ({ data: rpc[name] ?? null, error: null }),
    from: (table: string) => {
      const builder = {
        select: (columns: string) => {
          selected[table] = [...(selected[table] ?? []), columns];
          return builder;
        },
        eq: () => builder,
        gte: () => builder,
        lte: () => builder,
        maybeSingle: async (): Promise<QueryResult> => {
          const data = tables[table];
          if (Array.isArray(data)) return { data: data[0] ?? null, error: null };
          return { data: data ?? null, error: null };
        },
        then: (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) => {
          const data = tables[table];
          const list = Array.isArray(data) ? data : data == null ? [] : [data];
          return Promise.resolve({ data: list, error: null }).then(resolve, reject);
        },
      };
      return builder;
    },
  };
  return client as unknown as SupabaseClient & { selected: Record<string, string[]> };
}

const SNAPSHOT = {
  characters: {
    id: "char-1",
    name: "Mira Greenmantle",
    squad_id: "squad-1",
    guild_id: "guild-1",
  },
  squads: [
    { id: "squad-1", name: "Cold Cut Crew" },
    { id: "squad-2", name: "Night Watch" },
  ],
  workout_logs: [{ date: "2027-01-04" }, { date: "2027-01-06" }, { date: "2027-01-08" }],
  workout_library: { title: "Gate carry" },
  objectives: { title: "Hold the gate" },
  missions: [
    {
      id: "mission-squad",
      title: "Barracks challenge",
      squad_id: "squad-1",
      status: "active",
      objectives: [{ id: "obj-1", title: "Hold the gate", current_value: 12, target_value: 40, unit: "reps" }],
    },
    {
      id: "mission-other",
      title: "Other squad work",
      squad_id: "squad-2",
      status: "active",
      objectives: [{ id: "obj-2", title: "Secret other squad", current_value: 9, target_value: 10, unit: "laps" }],
    },
    {
      id: "mission-company",
      title: "Company contract",
      squad_id: null,
      status: "active",
      objectives: [{ id: "obj-3", title: "Supply run", current_value: 80, target_value: 200, unit: "crates" }],
    },
    {
      id: "mission-done",
      title: "Archived march",
      squad_id: null,
      status: "completed",
      objectives: [{ id: "obj-4", title: "Old march", current_value: 1, target_value: 1, unit: "days" }],
    },
  ],
};

type DiscordBody = {
  content?: string;
  embeds?: { title?: string; description?: string; fields?: { name: string; value: string }[] }[];
  allowed_mentions?: { parse: string[] };
};

type FetchCall = {
  url: string;
  init: RequestInit;
  method: string;
  body: DiscordBody | null;
};

function jsonResponse(status: number, payload: unknown = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  };
}

function discordFetch(options?: {
  pins?: unknown;
  pinStatus?: number;
  pinsStatus?: number;
  postId?: string;
  squadStatus?: number;
  messages?: unknown;
  messagesStatus?: number;
  patchStatus?: number;
  patchBody?: unknown;
}) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = String(init?.method ?? "GET").toUpperCase();
    const href = String(input);
    if (method === "GET" && (href.endsWith("/messages/pins") || href.endsWith("/pins"))) {
      return jsonResponse(options?.pinsStatus ?? 200, options?.pins ?? []);
    }
    if (method === "GET" && href.includes("/messages")) {
      return jsonResponse(options?.messagesStatus ?? 200, options?.messages ?? []);
    }
    if (href.includes("/pins/") && method === "PUT") {
      return jsonResponse(options?.pinStatus ?? 204);
    }
    if (method === "PATCH") {
      return jsonResponse(options?.patchStatus ?? 200, options?.patchBody ?? { id: SCOREBOARD_MESSAGE_ID });
    }
    if (method === "POST" && href.includes("/messages")) {
      if (options?.squadStatus && Object.values(SQUAD_CHANNELS).some((id) => href.includes(id))) {
        return jsonResponse(options.squadStatus);
      }
      return jsonResponse(200, { id: options?.postId ?? "msg-1" });
    }
    return jsonResponse(200, {});
  }) as unknown as typeof fetch & { mock: { calls: unknown[][]; mockClear: () => void } };
}

function recordedCalls(fetchImpl: typeof fetch): FetchCall[] {
  return (fetchImpl as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls.map((call) => {
    const [url, init] = call as [string, RequestInit];
    let body: DiscordBody | null = null;
    if (init?.body) body = JSON.parse(String(init.body)) as DiscordBody;
    return { url: String(url), init, method: String(init?.method ?? "GET").toUpperCase(), body };
  });
}

function embedText(body: DiscordBody | null): string {
  if (!body) return "";
  const embed = body.embeds?.[0];
  const fields = (embed?.fields ?? []).map((field) => `${field.name}\n${field.value}`).join("\n");
  return [body.content ?? "", embed?.title ?? "", embed?.description ?? "", fields].join("\n");
}

function expectUnpingedBodies(calls: FetchCall[]) {
  for (const call of calls) {
    if (!call.body) continue;
    expect(call.body.allowed_mentions).toEqual({ parse: [] });
  }
}

function monthlyCalls(calls: FetchCall[], channelId = MONTHLY_CHANNEL_ID) {
  return calls.filter((call) => call.url.includes(channelId));
}

describe("discord progress formatting", () => {
  it("shows the character, weekly count, squad challenge, and company challenge", () => {
    const text = formatProgressPost({
      characterName: "Mira Greenmantle",
      squadName: "Night Watch",
      logged: "Logged a strength workout",
      weekWorkouts: 3,
      squadChallenges: [{ title: "Hold the gate", current: 12, target: 40, unit: "reps" }],
      companyChallenges: [{ title: "Supply run", current: 80, target: 200, unit: "crates" }],
    });
    expect(text).toContain("Mira Greenmantle · Night Watch");
    expect(text).toContain("Logged a strength workout");
    expect(text).toContain("3 workouts this week");
    expect(text).toContain("Hold the gate: 12 / 40 reps");
    expect(text).toContain("Supply run: 80 / 200 crates");
    expect(formatChallengeProgress({ title: "Supply run", current: 80, target: 200, unit: "crates" })).toBe(
      "Supply run: 80 / 200 crates",
    );
  });

  it("formats a concise squad workout report without company totals", () => {
    const text = formatSquadWorkoutReport({
      characterName: "Mira Greenmantle",
      logged: "logged a strength workout",
      weekWorkouts: 3,
      squadChallenges: [{ title: "Hold the gate", current: 12, target: 40, unit: "reps" }],
    });
    expect(text.split("\n")).toHaveLength(2);
    expect(text).toContain("Mira Greenmantle");
    expect(text).toContain("logged a strength workout");
    expect(text).toContain("3 workouts this week");
    expect(text).toContain("Hold the gate");
    expect(text).toContain(renderProgressBar(12, 40, "reps"));
    expect(text).not.toContain("Supply run");
    expect(text).not.toContain("Monthly Challenges Scoreboard");
  });

  it("formats a running monthly scoreboard with the contributor", () => {
    const text = formatMonthlyChallengeTotal({
      characterName: "Mira Greenmantle",
      squadName: "Cold Cut Crew",
      logged: "logged a strength workout",
      squadChallengeGroups: [
        { squadName: "Cold Cut Crew", challenges: [{ title: "Hold the gate", current: 12, target: 40, unit: "reps" }] },
      ],
      companyChallenges: [{ title: "Supply run", current: 80, target: 200, unit: "crates" }],
    });
    expect(text).toContain("Monthly Challenges Scoreboard");
    expect(text).toContain("Hold the gate");
    expect(text).toContain(renderProgressBar(12, 40, "reps"));
    expect(text).toContain("Supply run");
    expect(text).toContain(renderProgressBar(80, 200, "crates"));
    expect(text).toContain("Latest action");
    expect(text).toContain("Mira Greenmantle (CCC) logged a strength workout");
  });

  it("keeps emails, real names, and workout notes out of the formatted post", () => {
    const text = formatSquadWorkoutReport({
      characterName: "Mira Greenmantle",
      logged: "logged a strength workout",
      weekWorkouts: 3,
      squadChallenges: [{ title: "Hold the gate", current: 12, target: 40, unit: "reps" }],
    });
    expect(text).not.toContain("jane.doe@example.test");
    expect(text).not.toContain("Jane Doe");
    expect(text).not.toContain("felt awful after the third set");
    expect(text).not.toMatch(/@/);
  });
});

describe("squad channel matching", () => {
  it("matches Cold Cut Crew, Mid Saturday, and Red Bull Monster case-insensitively", () => {
    expect(resolveSquadChannelId("Cold Cut Crew", SQUAD_CHANNELS)).toBe(SQUAD_CHANNELS["cold-cut-crew"]);
    expect(resolveSquadChannelId("COLD CUT CREW", SQUAD_CHANNELS)).toBe(SQUAD_CHANNELS["cold-cut-crew"]);
    expect(resolveSquadChannelId("cold cut", SQUAD_CHANNELS)).toBe(SQUAD_CHANNELS["cold-cut-crew"]);
    expect(resolveSquadChannelId("CCC", SQUAD_CHANNELS)).toBe(SQUAD_CHANNELS["cold-cut-crew"]);
    expect(resolveSquadChannelId("Mid Saturday", SQUAD_CHANNELS)).toBe(SQUAD_CHANNELS["mid-saturday"]);
    expect(resolveSquadChannelId("mid saturday", SQUAD_CHANNELS)).toBe(SQUAD_CHANNELS["mid-saturday"]);
    expect(resolveSquadChannelId("Red Bull Monster", SQUAD_CHANNELS)).toBe(SQUAD_CHANNELS["red-bull-monster"]);
    expect(resolveSquadChannelId("red bull", SQUAD_CHANNELS)).toBe(SQUAD_CHANNELS["red-bull-monster"]);
    expect(resolveSquadChannelId("RBM", SQUAD_CHANNELS)).toBe(SQUAD_CHANNELS["red-bull-monster"]);
    expect(resolveSquadChannelId("rbm", SQUAD_CHANNELS)).toBe(SQUAD_CHANNELS["red-bull-monster"]);
  });

  it("returns null for an unmapped squad or a missing squad name", () => {
    expect(resolveSquadChannelId("Night Watch", SQUAD_CHANNELS)).toBeNull();
    expect(resolveSquadChannelId("Unmapped Squad", SQUAD_CHANNELS)).toBeNull();
    expect(resolveSquadChannelId(null, SQUAD_CHANNELS)).toBeNull();
    expect(resolveSquadChannelId("Cold Cut Crew", {})).toBeNull();
  });

  it("treats invalid squad channel JSON as empty", () => {
    expect(parseSquadChannelsJson(undefined)).toEqual({});
    expect(parseSquadChannelsJson("not-json")).toEqual({});
    expect(parseSquadChannelsJson("[]")).toEqual({});
    expect(parseSquadChannelsJson(JSON.stringify(SQUAD_CHANNELS))).toEqual(SQUAD_CHANNELS);
  });
});

describe("discord progress loading", () => {
  it("builds a post from the member client and never selects notes, email, or a real name", async () => {
    const client = fakeClient(SNAPSHOT);
    const snapshot = await loadDiscordProgressSnapshot(client, "user-1", { kind: "workout", type: "strength" });
    expect(snapshot?.characterName).toBe("Mira Greenmantle");
    expect(snapshot?.squadName).toBe("Cold Cut Crew");
    expect(snapshot?.logged).toBe("logged a strength workout");
    expect(snapshot?.weekWorkouts).toBe(3);
    expect(snapshot?.squadChallenges).toEqual([
      { id: "obj-1", title: "Hold the gate", current: 12, target: 40, unit: "reps" },
    ]);
    const text = await loadDiscordProgressPost(client, "user-1", { kind: "workout", type: "strength" });
    expect(text).toContain("Mira Greenmantle (CCC) logged a strength workout");
    expect(text).toContain("Hold the gate");
    expect(text).toContain(renderProgressBar(12, 40, "reps"));
    expect(text).toContain("Supply run");
    expect(text).toContain(renderProgressBar(80, 200, "crates"));
    expect(text).not.toContain("Old march");
    const selected = Object.values(client.selected).flat().join(" ");
    expect(selected).toContain("name");
    expect(selected).not.toMatch(/notes|email|display_name|exercise/i);
  });

  it("summarizes a challenge without the player's free-text note", async () => {
    const client = fakeClient(SNAPSHOT);
    const text = await loadDiscordProgressPost(client, "user-1", {
      kind: "objective",
      objectiveId: "obj-1",
      amount: 2,
    });
    expect(text).toContain("added +2 to Hold the gate");
    expect(text).not.toContain("felt awful after the third set");
  });
});

describe("discord progress posting", () => {
  beforeEach(() => {
    resetDiscordProgressMemory();
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    resetDiscordProgressMemory();
    vi.mocked(console.info).mockRestore();
    vi.mocked(console.error).mockRestore();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("stays off unless the flag is exactly true and the token plus a channel are set", () => {
    expect(discordProgressRouting({})).toBeNull();
    expect(discordProgressConfig({})).toBeNull();
    expect(discordProgressConfig({ ...ENABLED_ENV, DISCORD_PROGRESS_ENABLED: undefined })).toBeNull();
    expect(discordProgressConfig({ ...ENABLED_ENV, DISCORD_PROGRESS_ENABLED: "false" })).toBeNull();
    expect(discordProgressConfig({ ...ENABLED_ENV, DISCORD_PROGRESS_ENABLED: "1" })).toBeNull();
    expect(discordProgressConfig({ ...ENABLED_ENV, DISCORD_BOT_TOKEN: "" })).toBeNull();
    expect(discordProgressConfig({ ...ENABLED_ENV, DISCORD_PROGRESS_CHANNEL_ID: "  " })).toBeNull();
    expect(discordProgressConfig(ENABLED_ENV)).toEqual({
      token: "test-bot-token",
      channelId: LEGACY_CHANNEL_ID,
    });
    expect(discordProgressRouting(DUAL_ENV)).toEqual({
      token: "test-bot-token",
      monthlyChannelId: MONTHLY_CHANNEL_ID,
      squadChannels: SQUAD_CHANNELS,
    });
    expect(
      discordProgressRouting({
        DISCORD_PROGRESS_ENABLED: "true",
        DISCORD_BOT_TOKEN: "test-bot-token",
        DISCORD_SQUAD_CHANNELS_JSON: JSON.stringify(SQUAD_CHANNELS),
      }),
    ).toEqual({
      token: "test-bot-token",
      monthlyChannelId: null,
      squadChannels: SQUAD_CHANNELS,
    });
    expect(DISCORD_PROGRESS_TIMEOUT_MS).toBe(4000);
  });

  it("does not call Discord when posting is unset, false, or missing credentials", async () => {
    const fetchImpl = vi.fn();
    const client = fakeClient(SNAPSHOT);
    await notifyDiscordProgress(client, "user-1", { kind: "lifting" }, {}, fetchImpl);
    await notifyDiscordProgress(
      client,
      "user-1",
      { kind: "lifting" },
      { ...DUAL_ENV, DISCORD_PROGRESS_ENABLED: "false" },
      fetchImpl,
    );
    await notifyDiscordProgress(
      client,
      "user-1",
      { kind: "lifting" },
      { DISCORD_PROGRESS_ENABLED: "true", DISCORD_BOT_TOKEN: "test-bot-token" },
      fetchImpl,
    );
    await notifyDiscordProgress(
      client,
      "user-1",
      { kind: "lifting" },
      { ...DUAL_ENV, DISCORD_BOT_TOKEN: "" },
      fetchImpl,
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("posts a workout report to the squad training log and upserts the monthly scoreboard", async () => {
    const fetchImpl = discordFetch();
    const client = fakeClient(SNAPSHOT);
    await notifyDiscordProgress(client, "user-1", { kind: "workout", type: "strength" }, DUAL_ENV, fetchImpl);
    const calls = recordedCalls(fetchImpl);
    const squadPost = calls.find(
      (call) => call.method === "POST" && call.url.includes(SQUAD_CHANNELS["cold-cut-crew"]),
    );
    const monthly = monthlyCalls(calls);
    expect(squadPost).toBeTruthy();
    expect(squadPost?.url).toBe(`https://discord.com/api/v10/channels/${SQUAD_CHANNELS["cold-cut-crew"]}/messages`);
    expect(squadPost?.body?.allowed_mentions).toEqual({ parse: [] });
    expect(squadPost?.body?.content).toContain("Mira Greenmantle");
    expect(squadPost?.body?.content).toContain("logged a strength workout");
    expect(squadPost?.body?.content).toContain("3 workouts this week");
    expect(squadPost?.body?.content).toContain(renderProgressBar(12, 40, "reps"));
    expect(squadPost?.body?.content?.split("\n").length).toBeLessThanOrEqual(2);
    expect(squadPost?.body?.content).not.toContain("Supply run");
    expect(monthly.some((call) => call.method === "GET" && call.url.endsWith("/pins"))).toBe(true);
    expect(monthly.some((call) => call.method === "GET" && call.url.includes("/messages?limit=25"))).toBe(true);
    const scoreboardPost = monthly.find((call) => call.method === "POST" && call.url.endsWith("/messages"));
    expect(scoreboardPost?.body?.embeds?.[0]?.title).toBe("Monthly Challenges Scoreboard");
    expect(embedText(scoreboardPost?.body ?? null)).toContain(renderProgressBar(12, 40, "reps"));
    expect(embedText(scoreboardPost?.body ?? null)).toContain(renderProgressBar(80, 200, "crates"));
    expect(embedText(scoreboardPost?.body ?? null)).toContain("Mira Greenmantle (CCC) logged a strength workout");
    expect(monthly.some((call) => call.method === "PUT" && call.url.includes("/pins/msg-1"))).toBe(true);
    expectUnpingedBodies(calls);
    expect(calls.every((call) => call.init.signal instanceof AbortSignal)).toBe(true);
  });

  it("edits the pinned bot scoreboard in place instead of posting a new message", async () => {
    const fetchImpl = discordFetch({
      pins: [
        {
          id: SCOREBOARD_MESSAGE_ID,
          author: { bot: true },
          embeds: [{ title: "Monthly Challenges Scoreboard" }],
        },
      ],
    });
    const client = fakeClient(SNAPSHOT);
    await notifyDiscordProgress(client, "user-1", { kind: "workout", type: "strength" }, DUAL_ENV, fetchImpl);
    const monthly = monthlyCalls(recordedCalls(fetchImpl));
    expect(monthly.some((call) => call.method === "GET" && call.url.endsWith("/pins"))).toBe(true);
    expect(monthly.some((call) => call.method === "GET" && call.url.includes("/messages?limit=25"))).toBe(false);
    const patch = monthly.find((call) => call.method === "PATCH");
    expect(patch?.url).toBe(
      `https://discord.com/api/v10/channels/${MONTHLY_CHANNEL_ID}/messages/${SCOREBOARD_MESSAGE_ID}`,
    );
    expect(patch?.body?.embeds?.[0]?.title).toBe("Monthly Challenges Scoreboard");
    expect(patch?.body?.allowed_mentions).toEqual({ parse: [] });
    expect(monthly.some((call) => call.method === "POST")).toBe(false);
    expect(monthly.some((call) => call.method === "PUT")).toBe(false);
  });

  it("posts and pins a new scoreboard when no bot pin exists", async () => {
    const fetchImpl = discordFetch({
      pins: [
        {
          id: "human-pin",
          author: { bot: false },
          embeds: [{ title: "Monthly Challenges Scoreboard" }],
        },
      ],
      postId: "fresh-scoreboard",
    });
    await upsertMonthlyScoreboard(
      {
        title: "Monthly Challenges Scoreboard",
        description: "Shared progress.",
        color: 1,
        fields: [{ name: "Latest action", value: "Mira logged a workout" }],
      },
      { token: "test-bot-token", channelId: MONTHLY_CHANNEL_ID },
      fetchImpl,
    );
    const calls = recordedCalls(fetchImpl);
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      `GET https://discord.com/api/v10/channels/${MONTHLY_CHANNEL_ID}/messages/pins`,
      `GET https://discord.com/api/v10/channels/${MONTHLY_CHANNEL_ID}/messages?limit=25`,
      `POST https://discord.com/api/v10/channels/${MONTHLY_CHANNEL_ID}/messages`,
      `PUT https://discord.com/api/v10/channels/${MONTHLY_CHANNEL_ID}/messages/pins/fresh-scoreboard`,
    ]);
    expect(calls[2]?.body?.allowed_mentions).toEqual({ parse: [] });
  });

  it("falls back to the legacy pins route when the current pins lookup fails", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = String(init?.method ?? "GET").toUpperCase();
      const href = String(input);
      if (method === "GET" && href.endsWith("/messages/pins")) return jsonResponse(404, { message: "Unknown Channel" });
      if (method === "GET" && href.endsWith("/pins")) {
        return jsonResponse(200, [
          {
            id: SCOREBOARD_MESSAGE_ID,
            author: { bot: true },
            embeds: [{ title: "Monthly Challenges Scoreboard" }],
          },
        ]);
      }
      if (method === "PATCH") return jsonResponse(200, { id: SCOREBOARD_MESSAGE_ID });
      return jsonResponse(200, {});
    }) as unknown as typeof fetch;
    await upsertMonthlyScoreboard(
      {
        title: "Monthly Challenges Scoreboard",
        description: "Shared progress.",
        color: 1,
        fields: [{ name: "Latest action", value: "Mira logged a workout" }],
      },
      { token: "test-bot-token", channelId: MONTHLY_CHANNEL_ID },
      fetchImpl,
    );
    const calls = recordedCalls(fetchImpl);
    expect(calls.some((call) => call.method === "GET" && call.url.endsWith("/pins") && !call.url.includes("/messages/pins"))).toBe(
      true,
    );
    expect(calls.some((call) => call.method === "PATCH")).toBe(true);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("finds an unpinned scoreboard in recent channel messages, patches it, and pins it", async () => {
    const fetchImpl = discordFetch({
      pins: [],
      messages: [
        {
          id: SCOREBOARD_MESSAGE_ID,
          author: { bot: true },
          embeds: [{ title: "Monthly Challenges Scoreboard", footer: { text: "emc-monthly-scoreboard" } }],
        },
      ],
    });
    await upsertMonthlyScoreboard(
      {
        title: "Monthly Challenges Scoreboard",
        description: "Shared progress.",
        color: 1,
        fields: [{ name: "Latest action", value: "Mira logged a workout" }],
      },
      { token: "test-bot-token", channelId: MONTHLY_CHANNEL_ID },
      fetchImpl,
    );
    const calls = recordedCalls(fetchImpl);
    expect(calls.some((call) => call.method === "GET" && call.url.includes("/messages?limit=25"))).toBe(true);
    const patch = calls.find((call) => call.method === "PATCH");
    expect(patch?.url).toBe(
      `https://discord.com/api/v10/channels/${MONTHLY_CHANNEL_ID}/messages/${SCOREBOARD_MESSAGE_ID}`,
    );
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    expect(calls.some((call) => call.method === "PUT" && call.url.includes(`/pins/${SCOREBOARD_MESSAGE_ID}`))).toBe(true);
  });

  it("matches a previous-version scoreboard by footer marker or legacy title text", async () => {
    const footerOnly = discordFetch({
      pins: [],
      messages: [
        {
          id: "legacy-footer",
          author: { bot: true },
          embeds: [{ title: "Company board", footer: { text: "emc-monthly-scoreboard" } }],
        },
      ],
    });
    await upsertMonthlyScoreboard(
      {
        title: "Monthly Challenges Scoreboard",
        description: "Shared progress.",
        color: 1,
        fields: [],
      },
      { token: "test-bot-token", channelId: MONTHLY_CHANNEL_ID },
      footerOnly,
    );
    expect(recordedCalls(footerOnly).some((call) => call.method === "PATCH" && call.url.endsWith("/legacy-footer"))).toBe(
      true,
    );
    expect(recordedCalls(footerOnly).some((call) => call.method === "POST")).toBe(false);

    const legacyText = discordFetch({
      pins: [],
      messages: [
        {
          id: "legacy-text",
          author: { bot: true },
          content: "Monthly Challenges Scoreboard\nShared company and squad progress.",
        },
      ],
    });
    await upsertMonthlyScoreboard(
      {
        title: "Monthly Challenges Scoreboard",
        description: "Shared progress.",
        color: 1,
        fields: [],
      },
      { token: "test-bot-token", channelId: MONTHLY_CHANNEL_ID },
      legacyText,
    );
    expect(recordedCalls(legacyText).some((call) => call.method === "PATCH" && call.url.endsWith("/legacy-text"))).toBe(true);
    expect(recordedCalls(legacyText).some((call) => call.method === "POST")).toBe(false);
  });

  it("falls back to recent messages when the pins lookup fails", async () => {
    const fetchImpl = discordFetch({
      pinsStatus: 403,
      messages: [
        {
          id: SCOREBOARD_MESSAGE_ID,
          author: { bot: true },
          embeds: [{ title: "Monthly Challenges Scoreboard" }],
        },
      ],
    });
    await upsertMonthlyScoreboard(
      {
        title: "Monthly Challenges Scoreboard",
        description: "Shared progress.",
        color: 1,
        fields: [{ name: "Latest action", value: "Mira logged a workout" }],
      },
      { token: "test-bot-token", channelId: MONTHLY_CHANNEL_ID },
      fetchImpl,
    );
    const calls = recordedCalls(fetchImpl);
    expect(calls.some((call) => call.method === "GET" && call.url.includes("/messages?limit=25"))).toBe(true);
    expect(calls.some((call) => call.method === "PATCH")).toBe(true);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("does not post a duplicate scoreboard when PATCH fails with a transient error", async () => {
    const fetchImpl = discordFetch({
      pins: [
        {
          id: SCOREBOARD_MESSAGE_ID,
          author: { bot: true },
          embeds: [{ title: "Monthly Challenges Scoreboard" }],
        },
      ],
      patchStatus: 429,
    });
    await upsertMonthlyScoreboard(
      {
        title: "Monthly Challenges Scoreboard",
        description: "Shared progress.",
        color: 1,
        fields: [{ name: "Latest action", value: "Mira logged a workout" }],
      },
      { token: "test-bot-token", channelId: MONTHLY_CHANNEL_ID },
      fetchImpl,
    );
    const calls = recordedCalls(fetchImpl);
    expect(calls.some((call) => call.method === "PATCH")).toBe(true);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    expect(console.error).toHaveBeenCalledWith(JSON.stringify({ status: "failed", code: 429 }));
  });

  it("posts a new scoreboard only when PATCH returns 404 Unknown Message", async () => {
    const fetchImpl = discordFetch({
      pins: [
        {
          id: SCOREBOARD_MESSAGE_ID,
          author: { bot: true },
          embeds: [{ title: "Monthly Challenges Scoreboard" }],
        },
      ],
      patchStatus: 404,
      patchBody: { message: "Unknown Message", code: 10008 },
      postId: "replacement-scoreboard",
    });
    await upsertMonthlyScoreboard(
      {
        title: "Monthly Challenges Scoreboard",
        description: "Shared progress.",
        color: 1,
        fields: [{ name: "Latest action", value: "Mira logged a workout" }],
      },
      { token: "test-bot-token", channelId: MONTHLY_CHANNEL_ID },
      fetchImpl,
    );
    const calls = recordedCalls(fetchImpl);
    expect(calls.some((call) => call.method === "PATCH")).toBe(true);
    expect(calls.some((call) => call.method === "POST" && call.url.endsWith("/messages"))).toBe(true);
    expect(calls.some((call) => call.method === "PUT" && call.url.includes("/pins/replacement-scoreboard"))).toBe(true);
  });

  it("does not throw when pinning the scoreboard returns 403", async () => {
    const fetchImpl = discordFetch({ pinStatus: 403, postId: "unpinned-scoreboard" });
    await expect(
      upsertMonthlyScoreboard(
        {
          title: "Monthly Challenges Scoreboard",
          description: "Shared progress.",
          color: 1,
          fields: [{ name: "Latest action", value: "Mira logged a workout" }],
        },
        { token: "test-bot-token", channelId: MONTHLY_CHANNEL_ID },
        fetchImpl,
      ),
    ).resolves.toBeUndefined();
    const calls = recordedCalls(fetchImpl);
    expect(calls.some((call) => call.method === "POST")).toBe(true);
    expect(calls.some((call) => call.method === "PUT" && call.url.includes("/pins/unpinned-scoreboard"))).toBe(true);
    expect(console.error).toHaveBeenCalledWith(JSON.stringify({ status: "failed", code: 403 }));
  });

  it("posts lifting and check-in reports to the mapped squad channel", async () => {
    const fetchImpl = discordFetch();
    const client = fakeClient(SNAPSHOT);
    await notifyDiscordProgress(client, "user-1", { kind: "lifting" }, DUAL_ENV, fetchImpl);
    await notifyDiscordProgress(client, "user-1", { kind: "checkin" }, DUAL_ENV, fetchImpl);
    const posts = recordedCalls(fetchImpl).filter(
      (call) => call.method === "POST" && call.url.includes(SQUAD_CHANNELS["cold-cut-crew"]),
    );
    expect(posts).toHaveLength(2);
    expect(posts.some((post) => post.body?.content?.includes("logged a lifting session"))).toBe(true);
    expect(posts.some((post) => post.body?.content?.includes("filed a weekly check-in"))).toBe(true);
  });

  it("does not post a second training-log message or scoreboard update for an identical recent check-in", async () => {
    const content = formatSquadWorkoutReport({
      characterName: "Mira Greenmantle",
      logged: "filed a weekly check-in",
      weekWorkouts: 3,
      squadChallenges: [{ id: "obj-1", title: "Hold the gate", current: 12, target: 40, unit: "reps" }],
    });
    const fetchImpl = discordFetch({
      messages: [
        {
          id: "already-posted",
          author: { bot: true },
          content,
          timestamp: new Date().toISOString(),
        },
      ],
    });
    await notifyDiscordProgress(fakeClient(SNAPSHOT), "user-1", { kind: "checkin" }, DUAL_ENV, fetchImpl);
    const calls = recordedCalls(fetchImpl);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);
    expect(console.error).toHaveBeenCalledWith(JSON.stringify({ status: "skipped", code: "duplicate" }));
  });

  it("treats an identical bot training-log line from the last few minutes as a duplicate", () => {
    const content = "Mira Greenmantle · filed a weekly check-in · 3 workouts this week";
    expect(
      recentIdenticalBotMessage(
        [{ author: { bot: true }, content, timestamp: new Date().toISOString() }],
        content,
      ),
    ).toBe(true);
    expect(
      recentIdenticalBotMessage(
        [{ author: { bot: true }, content, timestamp: new Date(Date.now() - 10 * 60 * 1000).toISOString() }],
        content,
      ),
    ).toBe(false);
  });

  it("posts objective progress only to the monthly challenge channel", async () => {
    const fetchImpl = discordFetch();
    const client = fakeClient(SNAPSHOT);
    await notifyDiscordProgress(
      client,
      "user-1",
      { kind: "objective", objectiveId: "obj-1", amount: 2 },
      DUAL_ENV,
      fetchImpl,
    );
    const calls = recordedCalls(fetchImpl);
    expect(calls.every((call) => call.url.includes(MONTHLY_CHANNEL_ID))).toBe(true);
    expect(calls.some((call) => call.url.includes(SQUAD_CHANNELS["cold-cut-crew"]))).toBe(false);
    const scoreboard = calls.find((call) => call.method === "POST" && call.url.endsWith("/messages"));
    expect(embedText(scoreboard?.body ?? null)).toContain("added +2 to Hold the gate");
    expect(embedText(scoreboard?.body ?? null)).toContain("Supply run");
  });

  it("celebrates a crossed milestone once, using the highest threshold", async () => {
    const fetchImpl = discordFetch();
    const client = fakeClient({
      ...SNAPSHOT,
      missions: SNAPSHOT.missions.map((mission) =>
        mission.id === "mission-squad"
          ? {
              ...mission,
              objectives: [{ id: "obj-1", title: "Hold the gate", current_value: 40, target_value: 40, unit: "reps" }],
            }
          : mission,
      ),
    });
    await notifyDiscordProgress(
      client,
      "user-1",
      { kind: "objective", objectiveId: "obj-1", amount: 24 },
      DUAL_ENV,
      fetchImpl,
    );
    const celebrations = recordedCalls(fetchImpl).filter(
      (call) => call.method === "POST" && call.body?.content && !call.body.embeds,
    );
    expect(celebrations).toHaveLength(1);
    expect(celebrations[0]?.body?.content).toContain("The company completed Hold the gate");
    expect(celebrations[0]?.body?.content).toContain(renderProgressBar(40, 40, "reps"));
    expect(celebrations[0]?.body?.content).not.toContain("50%");
    expect(celebrations[0]?.body?.allowed_mentions).toEqual({ parse: [] });
  });

  it("celebrates 50% and 75% crossings and stays quiet when no threshold is crossed", async () => {
    const halfway = discordFetch();
    await notifyDiscordProgress(
      fakeClient({
        ...SNAPSHOT,
        missions: SNAPSHOT.missions.map((mission) =>
          mission.id === "mission-squad"
            ? {
                ...mission,
                objectives: [{ id: "obj-1", title: "Hold the gate", current_value: 20, target_value: 40, unit: "reps" }],
              }
            : mission,
        ),
      }),
      "user-1",
      { kind: "objective", objectiveId: "obj-1", amount: 2 },
      DUAL_ENV,
      halfway,
    );
    expect(
      recordedCalls(halfway).some((call) => call.body?.content?.includes("The company reached 50% on Hold the gate")),
    ).toBe(true);

    const seventyFive = discordFetch();
    await notifyDiscordProgress(
      fakeClient({
        ...SNAPSHOT,
        missions: SNAPSHOT.missions.map((mission) =>
          mission.id === "mission-squad"
            ? {
                ...mission,
                objectives: [{ id: "obj-1", title: "Hold the gate", current_value: 30, target_value: 40, unit: "reps" }],
              }
            : mission,
        ),
      }),
      "user-1",
      { kind: "workout", type: "strength", objectiveId: "obj-1", delta: 2 },
      DUAL_ENV,
      seventyFive,
    );
    expect(
      recordedCalls(seventyFive).some((call) =>
        call.body?.content?.includes("The company reached 75% on Hold the gate"),
      ),
    ).toBe(true);

    const noCross = discordFetch();
    await notifyDiscordProgress(
      fakeClient(SNAPSHOT),
      "user-1",
      { kind: "objective", objectiveId: "obj-1", amount: 2 },
      DUAL_ENV,
      noCross,
    );
    expect(recordedCalls(noCross).some((call) => call.body?.content?.includes("The company reached"))).toBe(false);
    expect(recordedCalls(noCross).some((call) => call.body?.content?.includes("The company completed"))).toBe(false);
  });

  it("skips the squad post for an unmapped squad and never falls back to the monthly channel for the workout report", async () => {
    const fetchImpl = discordFetch();
    const client = fakeClient({
      ...SNAPSHOT,
      squads: [
        { id: "squad-1", name: "Night Watch" },
        { id: "squad-2", name: "Other Squad" },
      ],
    });
    await notifyDiscordProgress(client, "user-1", { kind: "workout", type: "strength" }, DUAL_ENV, fetchImpl);
    const calls = recordedCalls(fetchImpl);
    expect(calls.every((call) => call.url.includes(MONTHLY_CHANNEL_ID))).toBe(true);
    expect(calls.some((call) => call.body?.content?.startsWith("Mira Greenmantle"))).toBe(false);
    const scoreboard = calls.find((call) => call.method === "POST" && call.url.endsWith("/messages"));
    expect(scoreboard?.body?.embeds?.[0]?.title).toBe("Monthly Challenges Scoreboard");
  });

  it("skips the squad post when the character has no squad", async () => {
    const fetchImpl = discordFetch();
    const client = fakeClient({
      ...SNAPSHOT,
      characters: { ...SNAPSHOT.characters, squad_id: null },
    });
    await notifyDiscordProgress(client, "user-1", { kind: "checkin" }, DUAL_ENV, fetchImpl);
    const calls = recordedCalls(fetchImpl);
    expect(calls.every((call) => call.url.includes(MONTHLY_CHANNEL_ID))).toBe(true);
    const scoreboard = calls.find((call) => call.method === "POST" && call.url.endsWith("/messages"));
    expect(embedText(scoreboard?.body ?? null)).toContain("Mira Greenmantle filed a weekly check-in");
  });

  it("posts only the configured channel when the other destination is unset", async () => {
    const fetchImpl = discordFetch();
    const client = fakeClient(SNAPSHOT);
    await notifyDiscordProgress(
      client,
      "user-1",
      { kind: "workout", type: "strength" },
      {
        DISCORD_PROGRESS_ENABLED: "true",
        DISCORD_BOT_TOKEN: "test-bot-token",
        DISCORD_SQUAD_CHANNELS_JSON: JSON.stringify(SQUAD_CHANNELS),
      },
      fetchImpl,
    );
    expect(recordedCalls(fetchImpl).every((call) => call.url.includes(SQUAD_CHANNELS["cold-cut-crew"]))).toBe(true);

    (fetchImpl as unknown as { mockClear: () => void }).mockClear();
    await notifyDiscordProgress(
      client,
      "user-1",
      { kind: "workout", type: "strength" },
      {
        DISCORD_PROGRESS_ENABLED: "true",
        DISCORD_BOT_TOKEN: "test-bot-token",
        DISCORD_MONTHLY_CHALLENGE_CHANNEL_ID: MONTHLY_CHANNEL_ID,
      },
      fetchImpl,
    );
    expect(recordedCalls(fetchImpl).every((call) => call.url.includes(MONTHLY_CHANNEL_ID))).toBe(true);
  });

  it("keeps the legacy progress channel as the monthly destination", async () => {
    const fetchImpl = discordFetch();
    const client = fakeClient(SNAPSHOT);
    await notifyDiscordProgress(client, "user-1", { kind: "workout", type: "strength" }, ENABLED_ENV, fetchImpl);
    const calls = recordedCalls(fetchImpl);
    expect(calls.every((call) => call.url.includes(LEGACY_CHANNEL_ID))).toBe(true);
    const scoreboard = calls.find((call) => call.method === "POST" && call.url.endsWith("/messages"));
    expect(scoreboard?.body?.allowed_mentions).toEqual({ parse: [] });
    expect(scoreboard?.body?.embeds?.[0]?.title).toBe("Monthly Challenges Scoreboard");
    expect(embedText(scoreboard?.body ?? null)).toContain("Mira Greenmantle");
    expect(embedText(scoreboard?.body ?? null)).toContain(renderProgressBar(12, 40, "reps"));
    expect(embedText(scoreboard?.body ?? null)).toContain(renderProgressBar(80, 200, "crates"));
  });

  it("always sends allowed_mentions parse [] and never includes PII or the bot token", async () => {
    const fetchImpl = discordFetch();
    const client = fakeClient(SNAPSHOT);
    await notifyDiscordProgress(client, "user-1", { kind: "workout", type: "strength" }, DUAL_ENV, fetchImpl);
    expect(discordProgressPayload("hello").allowed_mentions).toEqual({ parse: [] });
    expect(
      discordScoreboardPayload({
        title: "Monthly Challenges Scoreboard",
        description: "Shared progress.",
        color: 1,
        fields: [],
      }).allowed_mentions,
    ).toEqual({ parse: [] });
    const calls = recordedCalls(fetchImpl);
    expectUnpingedBodies(calls);
    for (const call of calls) {
      const text = embedText(call.body);
      if (text.trim()) {
        expect(text).toContain("Mira Greenmantle");
        expect(text).not.toContain("jane.doe@example.test");
        expect(text).not.toContain("Jane Doe");
        expect(text).not.toContain("felt awful after the third set");
      }
      expect(JSON.stringify(call.body ?? {})).not.toContain("test-bot-token");
    }
    const logged = [...vi.mocked(console.info).mock.calls, ...vi.mocked(console.error).mock.calls].flat().join(" ");
    expect(logged).not.toContain("test-bot-token");
    expect(logged).not.toContain("session-token");
  });

  it("keeps PII out of a milestone celebration post", async () => {
    const fetchImpl = discordFetch();
    const client = fakeClient({
      ...SNAPSHOT,
      missions: SNAPSHOT.missions.map((mission) =>
        mission.id === "mission-company"
          ? {
              ...mission,
              objectives: [{ id: "obj-3", title: "Supply run", current_value: 100, target_value: 200, unit: "crates" }],
            }
          : mission,
      ),
    });
    await notifyDiscordProgress(
      client,
      "user-1",
      { kind: "objective", objectiveId: "obj-3", amount: 20 },
      DUAL_ENV,
      fetchImpl,
    );
    const celebration = recordedCalls(fetchImpl).find((call) => call.body?.content?.includes("The company reached 50%"));
    expect(celebration?.body?.content).toContain("Supply run");
    expect(celebration?.body?.content).not.toContain("jane.doe@example.test");
    expect(celebration?.body?.content).not.toContain("Jane Doe");
    expect(celebration?.body?.content).not.toContain("felt awful after the third set");
    expect(celebration?.body?.allowed_mentions).toEqual({ parse: [] });
  });

  it("does not throw when Discord returns 500, and logs only the status", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    await expect(
      postDiscordProgress("Mira logged a workout", { token: "test-bot-token", channelId: "1234567890" }, fetchImpl),
    ).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalledWith(JSON.stringify({ status: "failed", code: 500 }));
    const logged = vi.mocked(console.error).mock.calls.flat().join(" ");
    expect(logged).not.toContain("test-bot-token");
    expect(logged).not.toContain("Mira logged a workout");
  });

  it("does not throw when Discord times out", async () => {
    const timeout = new Error("aborted");
    timeout.name = "TimeoutError";
    const fetchImpl = vi.fn().mockRejectedValue(timeout);
    await expect(
      postDiscordProgress("Mira logged a workout", { token: "test-bot-token", channelId: "1234567890" }, fetchImpl),
    ).resolves.toBeUndefined();
    expect(fetchImpl.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(console.error).toHaveBeenCalledWith(JSON.stringify({ status: "failed", code: "timeout" }));
    const logged = vi.mocked(console.error).mock.calls.flat().join(" ");
    expect(logged).not.toContain("test-bot-token");
  });

  it("does not throw when loading progress fails", async () => {
    const fetchImpl = vi.fn();
    const client = {
      from: () => {
        throw new Error("jwt test-bot-token jane.doe@example.test");
      },
    } as unknown as SupabaseClient;
    await expect(
      notifyDiscordProgress(client, "user-1", { kind: "checkin" }, DUAL_ENV, fetchImpl),
    ).resolves.toBeUndefined();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(JSON.stringify({ status: "failed", code: "notify" }));
    const logged = vi.mocked(console.error).mock.calls.flat().join(" ");
    expect(logged).not.toContain("test-bot-token");
    expect(logged).not.toContain("jane.doe@example.test");
  });

  it("still posts the monthly total when the squad channel post fails", async () => {
    const fetchImpl = discordFetch({ squadStatus: 500 });
    const client = fakeClient(SNAPSHOT);
    await expect(
      notifyDiscordProgress(client, "user-1", { kind: "workout", type: "strength" }, DUAL_ENV, fetchImpl),
    ).resolves.toBeUndefined();
    const calls = recordedCalls(fetchImpl);
    expect(calls.some((call) => call.url.includes(SQUAD_CHANNELS["cold-cut-crew"]))).toBe(true);
    expect(calls.some((call) => call.url.includes(MONTHLY_CHANNEL_ID) && call.method === "POST")).toBe(true);
    expect(console.error).toHaveBeenCalledWith(JSON.stringify({ status: "failed", code: 500 }));
  });
});

describe("discord progress schedule", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.mocked(console.info).mockRestore();
    vi.mocked(console.error).mockRestore();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("does not schedule a post when the flag is off", async () => {
    vi.stubEnv("DISCORD_PROGRESS_ENABLED", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const client = fakeClient(SNAPSHOT);
    await expect(scheduleDiscordProgress(client, { kind: "checkin" })).resolves.toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("discord progress wiring", () => {
  it("is called after a successful write in the four log actions", () => {
    const activity = readFileSync(path.join(ROOT, "src/lib/actions/activity.ts"), "utf8");
    const journal = readFileSync(path.join(ROOT, "src/lib/actions/journal.ts"), "utf8");
    const campaign = readFileSync(path.join(ROOT, "src/lib/actions/campaign.ts"), "utf8");
    expect(activity).toContain("scheduleDiscordProgress");
    expect(activity).toContain('kind: "workout"');
    expect(activity).toContain('kind: "objective"');
    expect(journal).toContain('kind: "lifting"');
    expect(campaign).toContain('kind: "checkin"');
    expect(campaign).toContain("weeklyCheckinUnchanged");
    expect(activity).not.toMatch(/scheduleDiscordProgress\([^)]*notes/);
    expect(journal).not.toMatch(/scheduleDiscordProgress\([^)]*notes/);
  });
});
