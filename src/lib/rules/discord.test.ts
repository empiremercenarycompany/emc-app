import { describe, expect, it } from "vitest";
import {
  formatMonthlyChallengeTotal,
  formatProgressPost,
  formatSquadWorkoutReport,
  formatWeekWorkoutProgress,
} from "./discord";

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

  it("keeps squad workout reports and monthly totals free of PII", () => {
    const squad = formatSquadWorkoutReport({
      characterName: "Mira Greenmantle",
      logged: "Logged a strength workout",
      weekWorkouts: 3,
      squadChallenges: [{ title: "Hold the gate", current: 12, target: 40, unit: "reps" }],
    });
    const monthly = formatMonthlyChallengeTotal({
      characterName: "Mira Greenmantle",
      squadName: "Cold Cut Crew",
      logged: "Added 2 to Hold the gate",
      squadChallengeGroups: [
        { squadName: "Cold Cut Crew", challenges: [{ title: "Hold the gate", current: 12, target: 40, unit: "reps" }] },
      ],
      companyChallenges: [{ title: "Supply run", current: 4, target: 10, unit: "crates" }],
    });
    expect(squad).toContain("Mira Greenmantle");
    expect(squad).toContain("Hold the gate: 12 / 40 reps");
    expect(monthly).toContain("Mira Greenmantle · Cold Cut Crew just contributed");
    expect(monthly).toContain("Supply run: 4 / 10 crates");
    for (const text of [squad, monthly]) {
      expect(text).not.toContain("jane.doe@example.test");
      expect(text).not.toContain("Jane Doe");
      expect(text).not.toContain("felt awful after the third set");
    }
  });
});
