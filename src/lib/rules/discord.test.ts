import { describe, expect, it } from "vitest";
import {
  detectCrossedMilestone,
  formatLatestAction,
  formatMonthlyChallengeTotal,
  formatMonthlyScoreboardEmbed,
  formatProgressPost,
  formatSquadWorkoutReport,
  formatWeekWorkoutProgress,
  renderProgressBar,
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
      logged: "logged a strength workout",
      weekWorkouts: 3,
      squadChallenges: [{ title: "Hold the gate", current: 12, target: 40, unit: "reps" }],
    });
    const monthly = formatMonthlyChallengeTotal({
      characterName: "Mira Greenmantle",
      squadName: "Cold Cut Crew",
      logged: "added +2 to Hold the gate",
      squadChallengeGroups: [
        { squadName: "Cold Cut Crew", challenges: [{ title: "Hold the gate", current: 12, target: 40, unit: "reps" }] },
      ],
      companyChallenges: [{ title: "Supply run", current: 4, target: 10, unit: "crates" }],
    });
    expect(squad).toContain("Mira Greenmantle");
    expect(squad).toContain("Hold the gate");
    expect(squad).toContain(renderProgressBar(12, 40, "reps"));
    expect(squad.split("\n")).toHaveLength(2);
    expect(monthly).toContain("Monthly Challenges Scoreboard");
    expect(monthly).toContain("Mira Greenmantle (CCC) added +2 to Hold the gate");
    expect(monthly).toContain("Supply run");
    expect(monthly).toContain(renderProgressBar(4, 10, "crates"));
    for (const text of [squad, monthly]) {
      expect(text).not.toContain("jane.doe@example.test");
      expect(text).not.toContain("Jane Doe");
      expect(text).not.toContain("felt awful after the third set");
    }
  });
});

describe("renderProgressBar", () => {
  it("renders 0%, partial, 50%, and 100% as a 10-block bar", () => {
    expect(renderProgressBar(0, 20, "workouts")).toBe("░░░░░░░░░░ 0% (0/20 workouts)");
    expect(renderProgressBar(12, 20, "workouts")).toBe("██████░░░░ 60% (12/20 workouts)");
    expect(renderProgressBar(10, 20, "workouts")).toBe("█████░░░░░ 50% (10/20 workouts)");
    expect(renderProgressBar(20, 20, "workouts")).toBe("██████████ 100% (20/20 workouts)");
  });

  it("clamps filled blocks and percent when current is past the target", () => {
    expect(renderProgressBar(25, 20, "workouts")).toBe("██████████ 100% (25/20 workouts)");
  });

  it("handles a missing or non-positive target without throwing", () => {
    expect(renderProgressBar(5, 0, "workouts")).toBe("░░░░░░░░░░ 0% (5/0 workouts)");
    expect(renderProgressBar(5, -4)).toBe("░░░░░░░░░░ 0% (5/0)");
    expect(renderProgressBar(5, null)).toBe("░░░░░░░░░░ 0% (5/0)");
  });
});

describe("monthly scoreboard embed", () => {
  it("uses cooperative framing, progress bars, and a latest-action field", () => {
    const embed = formatMonthlyScoreboardEmbed({
      characterName: "Draven",
      squadName: "Red Bull Monster",
      logged: "logged a workout",
      squadChallengeGroups: [
        { squadName: "Red Bull Monster", challenges: [{ title: "Keep the Scholar Breathing", current: 8, target: 20, unit: "pages" }] },
      ],
      companyChallenges: [{ title: "Supply run", current: 12, target: 20, unit: "workouts" }],
    });
    expect(embed.title).toBe("Monthly Challenges Scoreboard");
    expect(embed.description.toLowerCase()).toContain("whole company");
    expect(embed.fields.map((field) => field.name)).toEqual([
      "Company challenges",
      "Squad challenges",
      "Latest action",
    ]);
    expect(embed.fields[0]?.value).toContain("██████░░░░ 60% (12/20 workouts)");
    expect(embed.fields[1]?.value).toContain("Keep the Scholar Breathing");
    expect(embed.fields[2]?.value).toBe("Draven (RBM) logged a workout");
    expect(embed.footer?.text).toBe("emc-monthly-scoreboard");
    expect(JSON.stringify(embed)).not.toMatch(/behind|rank|leader/i);
  });

  it("formats latest-action lines from the character name only", () => {
    expect(formatLatestAction({ characterName: "Draven", squadName: "RBM", action: "logged a workout" })).toBe(
      "Draven (RBM) logged a workout",
    );
    expect(
      formatLatestAction({
        characterName: "Draven",
        squadName: "Red Bull Monster",
        action: "added +1 to Keep the Scholar Breathing",
      }),
    ).toBe("Draven (RBM) added +1 to Keep the Scholar Breathing");
    expect(
      formatLatestAction({ characterName: "Draven", squadName: "Red Bull Monster", action: "filed a weekly check-in" }),
    ).toBe("Draven (RBM) filed a weekly check-in");
  });
});

describe("milestone detection", () => {
  it("detects crossing 50%, 75%, and 100%", () => {
    expect(detectCrossedMilestone(20, 40, 2)).toBe(50);
    expect(detectCrossedMilestone(30, 40, 2)).toBe(75);
    expect(detectCrossedMilestone(40, 40, 4)).toBe(100);
  });

  it("posts only the highest milestone when a jump crosses several thresholds", () => {
    expect(detectCrossedMilestone(40, 40, 24)).toBe(100);
    expect(detectCrossedMilestone(32, 40, 16)).toBe(75);
  });

  it("does not fire when progress stays below or above a threshold", () => {
    expect(detectCrossedMilestone(18, 40, 2)).toBeNull();
    expect(detectCrossedMilestone(22, 40, 2)).toBeNull();
    expect(detectCrossedMilestone(44, 40, 4)).toBeNull();
    expect(detectCrossedMilestone(20, 0, 2)).toBeNull();
    expect(detectCrossedMilestone(20, 40, 0)).toBeNull();
  });
});
