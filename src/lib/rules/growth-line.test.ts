import { describe, expect, it } from "vitest";
import { growthLogLine, growthSlotStates } from "./growth-line";

describe("growth line", () => {
  it("says awaiting seal, a full slot, or the launch line", () => {
    expect(growthLogLine({ outcome: "awarded", delta: 1, pool: "physical" })).toBe(
      "Logged. +1 Workouts Growth (awaiting seal). Your coach seals it at Saturday's table.",
    );
    expect(growthLogLine({ outcome: "capped", pool: "physical" })).toContain("full for this week");
    expect(growthLogLine({ outcome: "before_launch" })).toBe("Logged. Growth starts January 1.");
    expect(growthLogLine({ outcome: "not_cohort" })).toBe("Logged. Your coach can see it.");
    expect(growthLogLine({ outcome: "window", windowDays: 14 })).toContain("14-day Growth window");
    expect(growthLogLine({ outcome: "window", windowDays: 14 })).toContain("within the last 14 days");
    expect(growthLogLine({ outcome: "awarded", delta: 1, pool: "physical" })).not.toMatch(/failed|points/i);
  });

  it("reads slots from the player's own ledger", () => {
    expect(
      growthSlotStates([
        { pool: "physical", sealedAt: null, amount: 1 },
        { pool: "free", sealedAt: "2027-01-10", amount: 2 },
      ]),
    ).toMatchObject({ physical: "awaiting", free: "sealed", mental: "empty" });
  });
});
