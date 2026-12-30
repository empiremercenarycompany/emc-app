import { describe, expect, it } from "vitest";
import { calendarDate, formatDate } from "./dates";
import {
  companyClockInstant,
  companySessionDay,
  isUpcomingEveningSession,
  slotEndInstant,
  slotIdForInstant,
  slotIdFromCompanyHour,
  slotStartInstant,
  tableCheckinOpen,
} from "./slot-window";

function utcIso(instant: Date): string {
  return instant.toISOString();
}

describe("Saturday slot windows", () => {
  it("keeps evening at 8 PM to 11 PM and leaves the other slots alone", () => {
    expect(slotIdFromCompanyHour(9)).toBe("morning");
    expect(slotIdFromCompanyHour(13)).toBe("afternoon");
    expect(slotIdFromCompanyHour(14)).toBe("afternoon");
    expect(slotIdFromCompanyHour(19)).toBeNull();
    expect(slotIdFromCompanyHour(20)).toBe("evening");
    expect(slotIdFromCompanyHour(22)).toBe("evening");
    expect(slotIdFromCompanyHour(23)).toBe("evening");
  });

  it("lands evening sessions on the Saturday across the UTC date rollover", () => {
    const start = slotStartInstant("2027-01-02", "evening");
    const end = slotEndInstant("2027-01-02", "evening");
    expect(utcIso(start)).toBe("2027-01-03T03:00:00.000Z");
    expect(utcIso(end)).toBe("2027-01-03T06:00:00.000Z");
    expect(start.toISOString().slice(0, 10)).toBe("2027-01-03");
    expect(companySessionDay(utcIso(start))).toBe("2027-01-02");
    expect(companySessionDay(utcIso(end))).toBe("2027-01-02");
    expect(slotIdForInstant(utcIso(start))).toBe("evening");
    expect(slotIdForInstant(utcIso(end))).toBe("evening");
    expect(formatDate(calendarDate(start, "America/Denver"))).toBe("2027-01-02");
  });

  it("keeps the Saturday through the March 14, 2027 DST change", () => {
    const beforeStart = slotStartInstant("2027-03-13", "evening");
    const beforeEnd = slotEndInstant("2027-03-13", "evening");
    expect(utcIso(beforeStart)).toBe("2027-03-14T03:00:00.000Z");
    expect(utcIso(beforeEnd)).toBe("2027-03-14T06:00:00.000Z");
    expect(companySessionDay(utcIso(beforeStart))).toBe("2027-03-13");
    expect(companySessionDay(utcIso(beforeEnd))).toBe("2027-03-13");

    const afterStart = slotStartInstant("2027-03-20", "evening");
    const afterEnd = slotEndInstant("2027-03-20", "evening");
    expect(utcIso(afterStart)).toBe("2027-03-21T02:00:00.000Z");
    expect(utcIso(afterEnd)).toBe("2027-03-21T05:00:00.000Z");
    expect(companySessionDay(utcIso(afterStart))).toBe("2027-03-20");
    expect(companySessionDay(utcIso(afterEnd))).toBe("2027-03-20");
    expect(slotIdForInstant(utcIso(afterStart))).toBe("evening");
  });

  it("does not move morning or afternoon off their Saturday", () => {
    expect(utcIso(slotStartInstant("2027-01-02", "morning"))).toBe("2027-01-02T16:00:00.000Z");
    expect(utcIso(slotStartInstant("2027-01-02", "afternoon"))).toBe("2027-01-02T20:00:00.000Z");
    expect(utcIso(slotStartInstant("2027-03-20", "afternoon"))).toBe("2027-03-20T19:00:00.000Z");
    expect(companySessionDay("2027-01-02T20:00:00.000Z")).toBe("2027-01-02");
  });

  it("opens table check-in on the Denver Saturday, including 11 PM", () => {
    const late = companyClockInstant("2027-01-02", 23);
    expect(tableCheckinOpen("2027-01-02", late)).toBe(true);
    expect(tableCheckinOpen("2027-01-02T00:00:00", late)).toBe(true);
    expect(tableCheckinOpen(utcIso(late), late)).toBe(true);
    expect(tableCheckinOpen("2027-01-02", companyClockInstant("2027-01-03", 0))).toBe(false);
    expect(isUpcomingEveningSession("2027-01-02")).toBe(true);
    expect(isUpcomingEveningSession("2026-12-26")).toBe(false);
  });
});
