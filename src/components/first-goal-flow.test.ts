import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FirstGoalFlow } from "./first-goal-flow";
import { MentalGoalForm } from "./mental-goal-form";
import { GOAL_COACH_LINE } from "@/lib/rules/first-goal";

const ROOT = path.resolve(__dirname, "../..");

describe("first goal layout", () => {
  it("stacks each category title above its stat and leaves the coach line to the page", () => {
    const html = renderToStaticMarkup(
      createElement(FirstGoalFlow, {
        signupGoals: ["Sleep 7 hours"],
        onSave: async () => null,
      }),
    );
    expect(html).toContain("first-goal-tiles");
    expect(html).toContain("first-goal-tile-title");
    expect(html).toContain("first-goal-tile-stat");
    expect(html).toContain("Skill and study");
    expect(html).toContain("Mindfulness");
    expect(html).toContain("Intelligence");
    expect(html).toContain("Wisdom");
    expect(html).toContain("Constitution");
    expect(html).toContain("Charisma");
    expect(html).not.toContain(GOAL_COACH_LINE);
    expect(html).not.toContain("Sharp mind");
    expect(html).not.toContain("Calm and awareness");
  });

  it("keeps the coach notice on the first-goal page once", () => {
    const page = readFileSync(path.join(ROOT, "src/app/goals/first/page.tsx"), "utf8");
    const flow = readFileSync(path.join(ROOT, "src/components/first-goal-flow.tsx"), "utf8");
    expect(page).toContain("lede={GOAL_COACH_LINE}");
    expect(flow).not.toContain("GOAL_COACH_LINE");
  });
});

describe("mental goal form", () => {
  it("names Intelligence and Wisdom with the broader habit labels", () => {
    const html = renderToStaticMarkup(
      createElement(MentalGoalForm, {
        required: true,
        onSaved: () => undefined,
      }),
    );
    expect(html).toContain("Skill, study, and clear thinking");
    expect(html).toContain("Mindfulness, presence, and judgment");
    expect(html).not.toContain("Memory and clear thinking");
    expect(html).not.toContain("Awareness and good judgment");
  });
});
