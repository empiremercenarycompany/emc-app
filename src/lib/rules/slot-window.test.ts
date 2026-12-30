import { describe, expect, it } from "vitest";
import { calendarDate, formatDate } from "./dates";
import {
  companyClockInstant,
  companySessionDay,
  isUpcomingSaturdaySession,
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
  it("keeps morning at 8 AM to 11 AM and evening at 7 PM to 10 PM", () => {
    expect(slotIdFromCompanyHour(8)).toBe("morning");
    expect(slotIdFromCompanyHour(9)).toBe("morning");
    expect(slotIdFromCompanyHour(11)).toBe("morning");
    expect(slotIdFromCompanyHour(12)).toBeNull();
    expect(slotIdFromCompanyHour(13)).toBe("afternoon");
    expect(slotIdFromCompanyHour(14)).toBe("afternoon");
    expect(slotIdFromCompanyHour(19)).toBe("evening");
    expect(slotIdFromCompanyHour(21)).toBe("evening");
    expect(slotIdFromCompanyHour(22)).toBe("evening");
    expect(slotIdFromCompanyHour(23)).toBeNull();
  });

  it("lands restored evening sessions on the Saturday across the UTC date rollover", () => {
    const start = slotStartInstant("2027-01-02", "evening");
    const end = slotEndInstant("2027-01-02", "evening");
    expect(utcIso(start)).toBe("2027-01-03T02:00:00.000Z");
    expect(utcIso(end)).toBe("2027-01-03T05:00:00.000Z");
    expect(start.toISOString().slice(0, 10)).toBe("2027-01-03");
    expect(companySessionDay(utcIso(start))).toBe("2027-01-02");
    expect(companySessionDay(utcIso(end))).toBe("2027-01-02");
    expect(slotIdForInstant(utcIso(start))).toBe("evening");
    expect(slotIdForInstant(utcIso(end))).toBe("evening");
    expect(formatDate(calendarDate(start, "America/Denver"))).toBe("2027-01-02");
  });

  it("keeps morning and evening on Saturday through the March 14, 2027 DST change", () => {
    expect(utcIso(slotStartInstant("2027-01-02", "morning"))).toBe("2027-01-02T15:00:00.000Z");
    expect(utcIso(slotEndInstant("2027-01-02", "morning"))).toBe("2027-01-02T18:00:00.000Z");
    expect(companySessionDay(utcIso(slotStartInstant("2027-01-02", "morning")))).toBe("2027-01-02");

    const beforeMorning = slotStartInstant("2027-03-13", "morning");
    const beforeEvening = slotStartInstant("2027-03-13", "evening");
    expect(utcIso(beforeMorning)).toBe("2027-03-13T15:00:00.000Z");
    expect(utcIso(beforeEvening)).toBe("2027-03-14T02:00:00.000Z");
    expect(companySessionDay(utcIso(beforeMorning))).toBe("2027-03-13");
    expect(companySessionDay(utcIso(slotEndInstant("2027-03-13", "evening")))).toBe("2027-03-13");

    const afterMorning = slotStartInstant("2027-03-20", "morning");
    const afterEveningStart = slotStartInstant("2027-03-20", "evening");
    const afterEveningEnd = slotEndInstant("2027-03-20", "evening");
    expect(utcIso(afterMorning)).toBe("2027-03-20T14:00:00.000Z");
    expect(utcIso(slotEndInstant("2027-03-20", "morning"))).toBe("2027-03-20T17:00:00.000Z");
    expect(utcIso(afterEveningStart)).toBe("2027-03-21T01:00:00.000Z");
    expect(utcIso(afterEveningEnd)).toBe("2027-03-21T04:00:00.000Z");
    expect(companySessionDay(utcIso(afterMorning))).toBe("2027-03-20");
    expect(companySessionDay(utcIso(afterEveningStart))).toBe("2027-03-20");
    expect(companySessionDay(utcIso(afterEveningEnd))).toBe("2027-03-20");
    expect(slotIdForInstant(utcIso(afterMorning))).toBe("morning");
    expect(slotIdForInstant(utcIso(afterEveningStart))).toBe("evening");
  });

  it("does not move afternoon off its Saturday", () => {
    expect(utcIso(slotStartInstant("2027-01-02", "afternoon"))).toBe("2027-01-02T20:00:00.000Z");
    expect(utcIso(slotStartInstant("2027-03-20", "afternoon"))).toBe("2027-03-20T19:00:00.000Z");
    expect(companySessionDay("2027-01-02T20:00:00.000Z")).toBe("2027-01-02");
  });

  it("opens table check-in on the Denver Saturday, including 10 PM", () => {
    const late = companyClockInstant("2027-01-02", 22);
    expect(tableCheckinOpen("2027-01-02", late)).toBe(true);
    expect(tableCheckinOpen("2027-01-02T00:00:00", late)).toBe(true);
    expect(tableCheckinOpen(utcIso(late), late)).toBe(true);
    expect(tableCheckinOpen("2027-01-02", companyClockInstant("2027-01-03", 0))).toBe(false);
    expect(isUpcomingSaturdaySession("2027-01-02")).toBe(true);
    expect(isUpcomingSaturdaySession("2026-12-26")).toBe(false);
  });
});
