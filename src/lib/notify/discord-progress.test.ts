import { readFileSync } from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatChallengeProgress,
  formatMonthlyChallengeTotal,
  formatProgressPost,
  formatSquadWorkoutReport,
} from "@/lib/rules/discord";
import {
  DISCORD_PROGRESS_TIMEOUT_MS,
  discordProgressConfig,
  discordProgressPayload,
  discordProgressRouting,
  loadDiscordProgressPost,
  loadDiscordProgressSnapshot,
  notifyDiscordProgress,
  parseSquadChannelsJson,
  postDiscordProgress,
  resolveSquadChannelId,
  scheduleDiscordProgress,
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

function postedBodies(fetchImpl: ReturnType<typeof vi.fn>) {
  return fetchImpl.mock.calls.map((call) => {
    const [url, init] = call as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as { content: string; allowed_mentions: { parse: string[] } };
    return { url, init, body };
  });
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
      logged: "Logged a strength workout",
      weekWorkouts: 3,
      squadChallenges: [{ title: "Hold the gate", current: 12, target: 40, unit: "reps" }],
    });
    expect(text).toContain("Mira Greenmantle");
    expect(text).toContain("Logged a strength workout");
    expect(text).toContain("3 workouts this week");
    expect(text).toContain("Hold the gate: 12 / 40 reps");
    expect(text).not.toContain("Supply run");
    expect(text).not.toContain("Monthly challenge totals");
  });

  it("formats a running monthly total with the contributor", () => {
    const text = formatMonthlyChallengeTotal({
      characterName: "Mira Greenmantle",
      squadName: "Cold Cut Crew",
      logged: "Logged a strength workout",
      squadChallengeGroups: [
        { squadName: "Cold Cut Crew", challenges: [{ title: "Hold the gate", current: 12, target: 40, unit: "reps" }] },
      ],
      companyChallenges: [{ title: "Supply run", current: 80, target: 200, unit: "crates" }],
    });
    expect(text).toContain("Monthly challenge totals");
    expect(text).toContain("Hold the gate: 12 / 40 reps");
    expect(text).toContain("Supply run: 80 / 200 crates");
    expect(text).toContain("Mira Greenmantle · Cold Cut Crew just contributed");
  });

  it("keeps emails, real names, and workout notes out of the formatted post", () => {
    const text = formatSquadWorkoutReport({
      characterName: "Mira Greenmantle",
      logged: "Logged a strength workout",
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
    expect(snapshot?.logged).toBe("Logged a strength workout");
    expect(snapshot?.weekWorkouts).toBe(3);
    expect(snapshot?.squadChallenges).toEqual([
      { title: "Hold the gate", current: 12, target: 40, unit: "reps" },
    ]);
    const text = await loadDiscordProgressPost(client, "user-1", { kind: "workout", type: "strength" });
    expect(text).toContain("Mira Greenmantle · Cold Cut Crew just contributed");
    expect(text).toContain("Hold the gate: 12 / 40 reps");
    expect(text).toContain("Supply run: 80 / 200 crates");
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
    expect(text).toContain("Added 2 to Hold the gate");
    expect(text).not.toContain("felt awful after the third set");
  });
});

describe("discord progress posting", () => {
  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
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

  it("posts a workout report to the squad training log and a running total to the monthly channel", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    const client = fakeClient(SNAPSHOT);
    await notifyDiscordProgress(client, "user-1", { kind: "workout", type: "strength" }, DUAL_ENV, fetchImpl);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const posts = postedBodies(fetchImpl);
    const squadPost = posts.find((post) => post.url.includes(SQUAD_CHANNELS["cold-cut-crew"]));
    const monthlyPost = posts.find((post) => post.url.includes(MONTHLY_CHANNEL_ID));
    expect(squadPost).toBeTruthy();
    expect(monthlyPost).toBeTruthy();
    expect(squadPost?.url).toBe(`https://discord.com/api/v10/channels/${SQUAD_CHANNELS["cold-cut-crew"]}/messages`);
    expect(monthlyPost?.url).toBe(`https://discord.com/api/v10/channels/${MONTHLY_CHANNEL_ID}/messages`);
    expect(squadPost?.body.allowed_mentions).toEqual({ parse: [] });
    expect(monthlyPost?.body.allowed_mentions).toEqual({ parse: [] });
    expect(squadPost?.body.content).toContain("Mira Greenmantle");
    expect(squadPost?.body.content).toContain("Logged a strength workout");
    expect(squadPost?.body.content).toContain("3 workouts this week");
    expect(squadPost?.body.content).toContain("Hold the gate: 12 / 40 reps");
    expect(squadPost?.body.content).not.toContain("Supply run");
    expect(squadPost?.body.content).not.toContain("Monthly challenge totals");
    expect(monthlyPost?.body.content).toContain("Monthly challenge totals");
    expect(monthlyPost?.body.content).toContain("Hold the gate: 12 / 40 reps");
    expect(monthlyPost?.body.content).toContain("Supply run: 80 / 200 crates");
    expect(monthlyPost?.body.content).toContain("Mira Greenmantle · Cold Cut Crew just contributed");
    expect(posts.every((post) => post.init.method === "POST")).toBe(true);
    expect(posts.every((post) => post.init.signal instanceof AbortSignal)).toBe(true);
  });

  it("posts lifting and check-in reports to the mapped squad channel", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    const client = fakeClient(SNAPSHOT);
    await notifyDiscordProgress(client, "user-1", { kind: "lifting" }, DUAL_ENV, fetchImpl);
    await notifyDiscordProgress(client, "user-1", { kind: "checkin" }, DUAL_ENV, fetchImpl);
    const posts = postedBodies(fetchImpl);
    expect(posts.filter((post) => post.url.includes(SQUAD_CHANNELS["cold-cut-crew"]))).toHaveLength(2);
    expect(posts.some((post) => post.body.content.includes("Logged a lifting session"))).toBe(true);
    expect(posts.some((post) => post.body.content.includes("Filed the weekly check-in"))).toBe(true);
  });

  it("posts objective progress only to the monthly challenge channel", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    const client = fakeClient(SNAPSHOT);
    await notifyDiscordProgress(
      client,
      "user-1",
      { kind: "objective", objectiveId: "obj-1", amount: 2 },
      DUAL_ENV,
      fetchImpl,
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [post] = postedBodies(fetchImpl);
    expect(post?.url).toBe(`https://discord.com/api/v10/channels/${MONTHLY_CHANNEL_ID}/messages`);
    expect(post?.body.content).toContain("Added 2 to Hold the gate");
    expect(post?.body.content).toContain("Supply run: 80 / 200 crates");
    expect(post?.url).not.toContain(SQUAD_CHANNELS["cold-cut-crew"]);
  });

  it("skips the squad post for an unmapped squad and never falls back to the monthly channel for the workout report", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    const client = fakeClient({
      ...SNAPSHOT,
      squads: [
        { id: "squad-1", name: "Night Watch" },
        { id: "squad-2", name: "Other Squad" },
      ],
    });
    await notifyDiscordProgress(client, "user-1", { kind: "workout", type: "strength" }, DUAL_ENV, fetchImpl);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [post] = postedBodies(fetchImpl);
    expect(post?.url).toBe(`https://discord.com/api/v10/channels/${MONTHLY_CHANNEL_ID}/messages`);
    expect(post?.body.content).toContain("Monthly challenge totals");
    expect(post?.body.content).not.toMatch(/^Mira Greenmantle\nLogged a strength workout/);
  });

  it("skips the squad post when the character has no squad", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    const client = fakeClient({
      ...SNAPSHOT,
      characters: { ...SNAPSHOT.characters, squad_id: null },
    });
    await notifyDiscordProgress(client, "user-1", { kind: "checkin" }, DUAL_ENV, fetchImpl);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [post] = postedBodies(fetchImpl);
    expect(post?.url).toContain(MONTHLY_CHANNEL_ID);
    expect(post?.body.content).toContain("Mira Greenmantle just contributed");
  });

  it("posts only the configured channel when the other destination is unset", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200 });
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
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(postedBodies(fetchImpl)[0]?.url).toContain(SQUAD_CHANNELS["cold-cut-crew"]);

    fetchImpl.mockClear();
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
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(postedBodies(fetchImpl)[0]?.url).toContain(MONTHLY_CHANNEL_ID);
  });

  it("keeps the legacy progress channel as the monthly destination", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    const client = fakeClient(SNAPSHOT);
    await notifyDiscordProgress(client, "user-1", { kind: "workout", type: "strength" }, ENABLED_ENV, fetchImpl);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`https://discord.com/api/v10/channels/${LEGACY_CHANNEL_ID}/messages`);
    const body = JSON.parse(String(init.body)) as { content: string; allowed_mentions: { parse: string[] } };
    expect(body.allowed_mentions).toEqual({ parse: [] });
    expect(body.content).toContain("Monthly challenge totals");
    expect(body.content).toContain("Mira Greenmantle");
    expect(body.content).toContain("Hold the gate: 12 / 40 reps");
    expect(body.content).toContain("Supply run: 80 / 200 crates");
  });

  it("always sends allowed_mentions parse [] and never includes PII or the bot token", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    const client = fakeClient(SNAPSHOT);
    await notifyDiscordProgress(client, "user-1", { kind: "workout", type: "strength" }, DUAL_ENV, fetchImpl);
    expect(discordProgressPayload("hello").allowed_mentions).toEqual({ parse: [] });
    for (const post of postedBodies(fetchImpl)) {
      expect(post.body.allowed_mentions).toEqual({ parse: [] });
      expect(post.body.content).toContain("Mira Greenmantle");
      expect(post.body.content).not.toContain("jane.doe@example.test");
      expect(post.body.content).not.toContain("Jane Doe");
      expect(post.body.content).not.toContain("felt awful after the third set");
      expect(JSON.stringify(post.body)).not.toContain("test-bot-token");
    }
    const logged = [...vi.mocked(console.info).mock.calls, ...vi.mocked(console.error).mock.calls].flat().join(" ");
    expect(logged).not.toContain("test-bot-token");
    expect(logged).not.toContain("session-token");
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
    const fetchImpl = vi.fn().mockImplementation(async (url: string) => {
      if (String(url).includes(SQUAD_CHANNELS["cold-cut-crew"])) return { ok: false, status: 500 };
      return { ok: true, status: 200 };
    });
    const client = fakeClient(SNAPSHOT);
    await expect(
      notifyDiscordProgress(client, "user-1", { kind: "workout", type: "strength" }, DUAL_ENV, fetchImpl),
    ).resolves.toBeUndefined();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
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
    expect(activity).not.toMatch(/scheduleDiscordProgress\([^)]*notes/);
    expect(journal).not.toMatch(/scheduleDiscordProgress\([^)]*notes/);
  });
});
