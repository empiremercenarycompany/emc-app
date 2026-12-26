import { describe, expect, it } from "vitest";
import {
  CMART_CHECKS,
  CMART_MARKER,
  cmartComplete,
  cmartFieldsPresent,
  cmartProse,
  cmartRequired,
  emptyCmartAnswers,
  flagsFromAnswers,
  goalFromAnswers,
  mentalGoalActive,
  mentalGoalCounts,
  mentalGoalSaveError,
  parseCmartAnswers,
  readCmartAnswers,
  seedCmartAnswers,
  visibleCmartDescription,
} from "./cmart";

const SAMPLE = {
  cmart_clear: "Walk for twenty minutes after dinner",
  cmart_measurable: "The days are marked on my calendar",
  cmart_attainable: "Yes. I have evenings and shoes",
  cmart_relevant: "A walk clears my head so I can think",
  cmart_timed: "This Friday",
};

describe("CMART mental goals", () => {
  it("names the five journal checks", () => {
    expect(CMART_CHECKS.map((check) => check.letter)).toEqual(["C", "M", "A", "R", "T"]);
    expect(CMART_CHECKS[4]?.prompt).toContain("An order without a deadline is a wish.");
  });

  it("asks each part in plain language without changing the meaning", () => {
    expect(CMART_CHECKS.map((check) => check.name)).toEqual(["Clear", "Measurable", "Attainable", "Relevant", "Timed"]);
    expect(CMART_CHECKS[0]?.ask).toMatch(/someone else could follow/i);
    expect(CMART_CHECKS[0]?.prompt).toMatch(/what you will do/i);
    expect(CMART_CHECKS[1]?.ask).toBe("How will you know it happened?");
    expect(CMART_CHECKS[2]?.ask).toMatch(/days and tools you already have/i);
    expect(CMART_CHECKS[3]?.ask).toMatch(/practice a skill/);
    expect(CMART_CHECKS[3]?.ask).toMatch(/stay present/);
    expect(CMART_CHECKS[3]?.ask).toMatch(/work in front of you/);
    expect(CMART_CHECKS[3]?.ask).not.toMatch(/memory and clear thinking/);
    expect(CMART_CHECKS[3]?.ask).not.toMatch(/good judgment/);
    expect(CMART_CHECKS[4]?.ask).toMatch(/day/i);
    expect(CMART_CHECKS[4]?.ask).toMatch(/due/i);
    for (const check of CMART_CHECKS) {
      expect(check.example.trim().length).toBeGreaterThan(0);
      expect(check.ask).not.toMatch(/\bpoints?\b|referral|battle master|personal training|squadmate/i);
      expect(check.example).not.toMatch(/\bpoints?\b|referral|battle master|personal training/i);
    }
  });

  it("stays on unless the config flag is false", () => {
    expect(cmartRequired(undefined)).toBe(true);
    expect(cmartRequired(true)).toBe(true);
    expect(cmartRequired(false)).toBe(false);
  });

  it("does not count a mental goal until every check is on", () => {
    const flags = { cmart_clear: true, cmart_measurable: true, cmart_attainable: true, cmart_relevant: true, cmart_timed: false };
    expect(cmartComplete(flags)).toBe(false);
    expect(mentalGoalActive({ category: "intelligence", required: true, flags })).toBe(false);
    expect(mentalGoalActive({ category: "wisdom", required: false, flags })).toBe(true);
    expect(
      mentalGoalActive({
        category: "charisma",
        required: true,
        flags,
      }),
    ).toBe(true);
    expect(mentalGoalActive({ category: "intelligence", required: true, flags: { ...flags, cmart_timed: true } })).toBe(true);
  });

  it("treats a filled answer as that part, and still saves when one is empty", () => {
    expect(cmartComplete(flagsFromAnswers(SAMPLE))).toBe(true);
    expect(mentalGoalCounts(true, SAMPLE)).toBe(true);
    const partial = { ...SAMPLE, cmart_timed: "   " };
    expect(flagsFromAnswers(partial).cmart_timed).toBe(false);
    expect(mentalGoalCounts(true, partial)).toBe(false);
    expect(mentalGoalCounts(false, partial)).toBe(true);
    expect(mentalGoalSaveError(partial, "intelligence", [])).toBeNull();
    expect(mentalGoalSaveError({ ...emptyCmartAnswers(), cmart_clear: "   " }, "wisdom", [])).toBe("Write what you will do.");
  });

  it("builds the goal from the answers and restores them on edit", () => {
    const built = goalFromAnswers(SAMPLE);
    expect(built.title).toBe(SAMPLE.cmart_clear);
    expect(built.description).toContain("How you'll know: The days are marked on my calendar");
    expect(built.description).toContain("You can finish it: Yes. I have evenings and shoes");
    expect(built.description).toContain("Why it matters: A walk clears my head so I can think");
    expect(built.description).toContain("Due: This Friday");
    expect(visibleCmartDescription(built.description)).toBe(cmartProse(SAMPLE));
    expect(visibleCmartDescription(built.description)).not.toContain(CMART_MARKER);
    expect(parseCmartAnswers(built.description)).toEqual(SAMPLE);
    expect(
      mentalGoalSaveError(SAMPLE, "intelligence", [{ id: "a", category: "intelligence", title: SAMPLE.cmart_clear }]),
    ).toBe("You already have that goal for this stat.");
    expect(
      mentalGoalSaveError(SAMPLE, "intelligence", [{ id: "a", category: "intelligence", title: SAMPLE.cmart_clear }], "a"),
    ).toBeNull();
  });

  it("reads the form fields and leaves an older note alone", () => {
    const data = new FormData();
    expect(cmartFieldsPresent(data)).toBe(false);
    data.set("cmart_clear", "  Read a chapter ");
    data.set("cmart_measurable", "I finished the chapter");
    data.set("cmart_attainable", "");
    data.set("cmart_relevant", "It helps me think");
    data.set("cmart_timed", `Friday ${CMART_MARKER} extra`);
    expect(cmartFieldsPresent(data)).toBe(true);
    const answers = readCmartAnswers(data);
    expect(answers.cmart_clear).toBe("Read a chapter");
    expect(answers.cmart_timed).toBe("Friday extra");
    expect(flagsFromAnswers(answers)).toMatchObject({
      cmart_clear: true,
      cmart_measurable: true,
      cmart_attainable: false,
      cmart_relevant: true,
      cmart_timed: true,
    });
    const built = goalFromAnswers(answers);
    expect(parseCmartAnswers(built.description)).toEqual(answers);
    expect(parseCmartAnswers("Finish the book")).toBeNull();
    expect(visibleCmartDescription("Finish the book")).toBe("Finish the book");
    expect(seedCmartAnswers("Read at night", null)).toMatchObject({ cmart_clear: "Read at night", cmart_measurable: "" });
    expect(seedCmartAnswers("Ignored", SAMPLE).cmart_clear).toBe(SAMPLE.cmart_clear);
  });
});
