import { describe, expect, it } from "vitest";
import { recentShowUpDays, returningAfterMiss, weeksShowedUp, weeksShowedUpLabel, type ShowedUpEvent } from "./showed-up";

const launch = "2027-01-01";

describe("weeks showed up", () => {
  it("counts a week once and ignores practice before launch", () => {
    const events: ShowedUpEvent[] = [
      { date: "2026-12-20", kind: "workout" },
      { date: "2027-01-04", kind: "workout" },
      { date: "2027-01-05", kind: "goal" },
      { date: "2027-01-11", kind: "attendance" },
    ];
    expect(weeksShowedUp(events, launch)).toBe(2);
    expect(weeksShowedUpLabel(2)).toBe("2 weeks showing up.");
    expect(weeksShowedUpLabel(1)).toBe("1 week showing up.");
  });

  it("counts a check-in week that reaches the launch date", () => {
    expect(weeksShowedUp([{ date: "2026-12-28", kind: "checkin" }], launch)).toBe(1);
    expect(weeksShowedUp([{ date: "2026-12-21", kind: "checkin" }], launch)).toBe(0);
  });

  it("counts the last 7 days without calling it a streak", () => {
    const events: ShowedUpEvent[] = [
      { date: "2027-01-04", kind: "workout" },
      { date: "2027-01-04", kind: "goal" },
      { date: "2027-01-08", kind: "attendance" },
      { date: "2026-12-30", kind: "workout" },
    ];
    expect(recentShowUpDays(events, "2027-01-10", launch)).toBe(1);
  });
});

describe("welcome back", () => {
  it("is the first log after a complete quiet Monday week", () => {
    const events: ShowedUpEvent[] = [{ date: "2027-01-04", kind: "workout" }];
    expect(returningAfterMiss(events, "2027-01-18", launch)).toBe(true);
    expect(returningAfterMiss(events, "2027-01-06", launch)).toBe(false);
    expect(returningAfterMiss([{ date: "2027-01-04", kind: "workout" }, { date: "2027-01-11", kind: "goal" }], "2027-01-18", launch)).toBe(false);
  });
});
