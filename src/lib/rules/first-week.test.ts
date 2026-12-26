import { describe, expect, it } from "vitest";
import { firstWeekVisible, missedLastWeek, playerCohortStart } from "./first-week";

describe("first week window", () => {
  it("uses the player's Jan 9 table so Session 1 does not hide the card", () => {
    expect(
      playerCohortStart({
        tableStartsOn: "2027-01-09",
        squadStartsOn: "2027-01-02",
        companyStart: "2027-01-02",
      }),
    ).toBe("2027-01-09");
    expect(
      firstWeekVisible({
        today: "2027-01-10",
        createdOn: "2026-12-20",
        cohortStart: "2027-01-09",
        goalSet: false,
        workLogged: false,
        checkinFiled: false,
      }),
    ).toBe(true);
    expect(
      firstWeekVisible({
        today: "2027-01-10",
        createdOn: "2026-12-20",
        cohortStart: "2027-01-02",
        goalSet: false,
        workLogged: false,
        checkinFiled: false,
      }),
    ).toBe(false);
  });

  it("flags a missing log from the prior company week", () => {
    expect(missedLastWeek({ today: "2027-01-12", lastLogDate: null, weekStart: "2027-01-11" })).toBe(true);
    expect(missedLastWeek({ today: "2027-01-12", lastLogDate: "2027-01-08", weekStart: "2027-01-11" })).toBe(false);
    expect(missedLastWeek({ today: "2027-01-12", lastLogDate: "2027-01-03", weekStart: "2027-01-11" })).toBe(true);
    expect(missedLastWeek({ today: "2027-01-12", lastLogDate: "2027-01-11", weekStart: "2027-01-11" })).toBe(false);
  });
});
