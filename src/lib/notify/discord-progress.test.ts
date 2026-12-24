import { readFileSync } from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatChallengeProgress, formatProgressPost } from "@/lib/rules/discord";
import {
  DISCORD_PROGRESS_TIMEOUT_MS,
  discordProgressConfig,
  discordProgressPayload,
  loadDiscordProgressPost,
  notifyDiscordProgress,
  postDiscordProgress,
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

const ENABLED_ENV = {
  DISCORD_PROGRESS_ENABLED: "true",
  DISCORD_BOT_TOKEN: "test-bot-token",
  DISCORD_PROGRESS_CHANNEL_ID: "1234567890",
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
        maybeSingle: async (): Promise<QueryResult> => ({ data: tables[table] ?? null, error: null }),
        then: (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) =>
          Promise.resolve({ data: tables[table] ?? [], error: null }).then(resolve, reject),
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
  squads: { name: "Night Watch" },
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

  it("keeps emails, real names, and workout notes out of the formatted post", () => {
    const text = formatProgressPost({
      characterName: "Mira Greenmantle",
      squadName: "Night Watch",
      logged: "Logged a strength workout",
      weekWorkouts: 3,
      squadChallenges: [{ title: "Hold the gate", current: 12, target: 40, unit: "reps" }],
      companyChallenges: [],
    });
    expect(text).not.toContain("jane.doe@example.test");
    expect(text).not.toContain("Jane Doe");
    expect(text).not.toContain("felt awful after the third set");
    expect(text).not.toMatch(/@/);
  });
});

describe("discord progress loading", () => {
  it("builds a post from the member client and never selects notes, email, or a real name", async () => {
    const client = fakeClient(SNAPSHOT);
    const text = await loadDiscordProgressPost(client, "user-1", { kind: "workout", type: "strength" });
    expect(text).toContain("Mira Greenmantle · Night Watch");
    expect(text).toContain("Logged a strength workout");
    expect(text).toContain("3 workouts this week");
    expect(text).toContain("Hold the gate: 12 / 40 reps");
    expect(text).toContain("Supply run: 80 / 200 crates");
    expect(text).not.toContain("Secret other squad");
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

  it("stays off unless the flag is exactly true and both token and channel are set", () => {
    expect(discordProgressConfig({})).toBeNull();
    expect(discordProgressConfig({ ...ENABLED_ENV, DISCORD_PROGRESS_ENABLED: undefined })).toBeNull();
    expect(discordProgressConfig({ ...ENABLED_ENV, DISCORD_PROGRESS_ENABLED: "false" })).toBeNull();
    expect(discordProgressConfig({ ...ENABLED_ENV, DISCORD_PROGRESS_ENABLED: "1" })).toBeNull();
    expect(discordProgressConfig({ ...ENABLED_ENV, DISCORD_BOT_TOKEN: "" })).toBeNull();
    expect(discordProgressConfig({ ...ENABLED_ENV, DISCORD_PROGRESS_CHANNEL_ID: "  " })).toBeNull();
    expect(discordProgressConfig(ENABLED_ENV)).toEqual({
      token: "test-bot-token",
      channelId: "1234567890",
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
      { ...ENABLED_ENV, DISCORD_PROGRESS_ENABLED: "false" },
      fetchImpl,
    );
    await notifyDiscordProgress(
      client,
      "user-1",
      { kind: "lifting" },
      { DISCORD_PROGRESS_ENABLED: "true", DISCORD_BOT_TOKEN: "test-bot-token" },
      fetchImpl,
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("always sends allowed_mentions parse [] and never includes PII or the bot token", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    const client = fakeClient(SNAPSHOT);
    await notifyDiscordProgress(client, "user-1", { kind: "workout", type: "strength" }, ENABLED_ENV, fetchImpl);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://discord.com/api/v10/channels/1234567890/messages");
    expect(init.method).toBe("POST");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(String(init.body)) as { content: string; allowed_mentions: { parse: string[] } };
    expect(body.allowed_mentions).toEqual({ parse: [] });
    expect(discordProgressPayload("hello").allowed_mentions).toEqual({ parse: [] });
    expect(body.content).toContain("Mira Greenmantle");
    expect(body.content).toContain("Hold the gate: 12 / 40 reps");
    expect(body.content).toContain("Supply run: 80 / 200 crates");
    expect(body.content).not.toContain("jane.doe@example.test");
    expect(body.content).not.toContain("Jane Doe");
    expect(body.content).not.toContain("felt awful after the third set");
    expect(JSON.stringify(body)).not.toContain("test-bot-token");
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
      notifyDiscordProgress(client, "user-1", { kind: "checkin" }, ENABLED_ENV, fetchImpl),
    ).resolves.toBeUndefined();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(JSON.stringify({ status: "failed", code: "notify" }));
    const logged = vi.mocked(console.error).mock.calls.flat().join(" ");
    expect(logged).not.toContain("test-bot-token");
    expect(logged).not.toContain("jane.doe@example.test");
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
