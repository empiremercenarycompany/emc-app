import { describe, expect, it } from "vitest";
import { formatProgressPost, formatWeekWorkoutProgress } from "./discord";

describe("discord progress copy", () => {
  it("uses the character name and keeps the weekly line short", () => {
    expect(formatWeekWorkoutProgress(1)).toBe("1 workout this week");
    expect(formatWeekWorkoutProgress(3)).toBe("3 workouts this week");
    const text = formatProgressPost({
      characterName: "Mira Greenmantle",
      squadName: null,
      logged: "Filed the weekly check-in",
      weekWorkouts: 1,
      squadChallenges: [],
      companyChallenges: [{ title: "Supply run", current: 4, target: 10, unit: "crates" }],
    });
    expect(text).toContain("Mira Greenmantle");
    expect(text).toContain("Filed the weekly check-in");
    expect(text).toContain("1 workout this week");
    expect(text).toContain("Company challenges");
    expect(text).toContain("Supply run: 4 / 10 crates");
    expect(text).not.toContain("Squad challenges");
  });
});
