import { describe, expect, it } from "vitest";
import { FRIDAY_NUDGE_BODY, sendFridayNudges, type NudgeLog, type NudgePlayer, type NudgeTransport } from "./friday-nudge";

function fake(players: NudgePlayer[]) {
  const sent: { to: string; subject: string; text: string }[] = [];
  const recorded = new Set<string>();
  const transport: NudgeTransport = {
    async send(input) {
      sent.push(input);
    },
  };
  const log: NudgeLog = {
    async alreadySent(characterId, weekStart) {
      return recorded.has(`${characterId}:${weekStart}`);
    },
    async record(characterId, weekStart) {
      recorded.add(`${characterId}:${weekStart}`);
    },
  };
  return { players, transport, log, sent };
}

describe("Friday nudge", () => {
  const eligible: NudgePlayer = {
    characterId: "c1",
    email: "player@example.test",
    weekStart: "2027-01-04",
  };

  it("sends nothing when the flag is off", async () => {
    const harness = fake([eligible]);
    const result = await sendFridayNudges({ enabled: false, ...harness });
    expect(result.sent).toBe(0);
    expect(harness.sent).toEqual([]);
  });

  it("sends one email per eligible player and never twice", async () => {
    const harness = fake([eligible, { ...eligible, characterId: "c2", email: "two@example.test" }]);
    const first = await sendFridayNudges({ enabled: true, ...harness });
    const second = await sendFridayNudges({ enabled: true, ...harness });
    expect(first.sent).toBe(2);
    expect(second.sent).toBe(0);
    expect(harness.sent).toHaveLength(2);
    for (const message of harness.sent) {
      expect(message.subject.startsWith("[PLACEHOLDER]")).toBe(true);
      expect(message.text.startsWith(FRIDAY_NUDGE_BODY.slice(0, 12))).toBe(true);
      expect(message.text).not.toMatch(/score|wisdom|answered/i);
    }
  });

  it("skips a player who did not opt in", async () => {
    const harness = fake([]);
    const result = await sendFridayNudges({ enabled: true, ...harness });
    expect(result.sent).toBe(0);
  });
});
