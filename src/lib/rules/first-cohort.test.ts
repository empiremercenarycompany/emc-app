import { describe, expect, it } from "vitest";
import { FIRST_COHORT_HELP, isFirstTimeRecruit } from "./first-cohort";

describe("first cohort", () => {
  it("keeps established players and test accounts out of the suggested list", () => {
    expect(isFirstTimeRecruit({ level: 1, className: null, inductedAt: null, email: "new@example.test" })).toBe(false);
    expect(isFirstTimeRecruit({ level: 2, className: null, inductedAt: null, email: "new.recruit@example.invalid" })).toBe(false);
    expect(isFirstTimeRecruit({ level: 1, className: "Fighter", inductedAt: null, email: "new.recruit@example.invalid" })).toBe(false);
    expect(isFirstTimeRecruit({ level: 1, className: null, inductedAt: "2027-02-01", email: "new.recruit@example.invalid" })).toBe(false);
    expect(isFirstTimeRecruit({ level: 1, className: null, inductedAt: null, email: "new.recruit@example.invalid" })).toBe(true);
    expect(FIRST_COHORT_HELP).toContain("signing up for the first time");
    expect(FIRST_COHORT_HELP).toContain("2nd or 3rd cohort");
  });
});