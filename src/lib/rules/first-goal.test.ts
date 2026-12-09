import { describe, expect, it } from "vitest";
import { finishedFirstGoal, signupPrompt, smallerHabit } from "./first-goal";

describe("first goal", () => {
  it("shows the sign-up sentence back", () => {
    expect(signupPrompt(["Sleep 7 hours"])).toBe("You told us: Sleep 7 hours. Make it your first goal?");
    expect(signupPrompt(["  "])).toBeNull();
  });

  it("fills all five CMART answers from three taps", () => {
    const goal = finishedFirstGoal({
      category: "intelligence",
      action: "Read 20 minutes on 4 days",
      days: 4,
      confidence: "probably",
    });
    expect(goal.counts).toBe(true);
    expect(goal.title).toBe("Read 20 minutes on 4 days");
    expect(goal.answers.cmart_measurable).toBe("4 days a week");
    expect(goal.answers.cmart_clear.length).toBeGreaterThan(0);
    expect(goal.answers.cmart_attainable.length).toBeGreaterThan(0);
    expect(goal.answers.cmart_relevant.length).toBeGreaterThan(0);
    expect(goal.answers.cmart_timed.length).toBeGreaterThan(0);
  });

  it("offers a half-size habit in one tap", () => {
    expect(smallerHabit("Read 20 minutes on 4 days", 4)).toEqual({
      text: "Read 10 minutes on 4 days",
      days: 2,
    });
  });

  it("does not require CMART for Constitution", () => {
    const goal = finishedFirstGoal({
      category: "constitution",
      action: "Get enough sleep",
      days: 7,
      confidence: "yes",
    });
    expect(goal.counts).toBe(true);
    expect(goal.title).toBe("Get enough sleep");
  });
});
