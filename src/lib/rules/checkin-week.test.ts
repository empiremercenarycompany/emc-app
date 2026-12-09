import { describe, expect, it } from "vitest";
import { areaCountsAsMet, checkinIsClosed, checkinWeekToFile, CHECKIN_WEEKEND_CLOSED } from "./checkin-week";

describe("Friday check-in state", () => {
  it("closes the player form on Saturday and Sunday", () => {
    expect(checkinIsClosed("2027-01-02", false)).toBe(true);
    expect(checkinIsClosed("2027-01-03", false)).toBe(true);
    expect(checkinIsClosed("2027-01-04", false)).toBe(false);
    expect(checkinIsClosed("2027-01-02", true)).toBe(false);
  });

  it("always files the Monday of this week", () => {
    expect(checkinWeekToFile("2027-01-06")).toBe("2027-01-04");
  });

  it("treats a skipped area as met", () => {
    expect(areaCountsAsMet(false, true)).toBe(true);
    expect(areaCountsAsMet(false, false)).toBe(false);
    expect(CHECKIN_WEEKEND_CLOSED).not.toMatch(/—|failed|points/i);
  });
});
