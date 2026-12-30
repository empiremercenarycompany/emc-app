import { describe, expect, it } from "vitest";
import { dayPartFromHour, sessionStartLabel, slotIdFromScheduledAt } from "./session-time";
import { slotEndInstant, slotStartInstant } from "./slot-window";

describe("session start labels", () => {
  it("names morning, afternoon, and evening from the hour", () => {
    expect(dayPartFromHour(8)).toBe("Morning");
    expect(dayPartFromHour(9)).toBe("Morning");
    expect(dayPartFromHour(13)).toBe("Afternoon");
    expect(dayPartFromHour(14)).toBe("Afternoon");
    expect(dayPartFromHour(19)).toBe("Evening");
    expect(dayPartFromHour(22)).toBe("Evening");
  });

  it("matches morning at 8 AM and evening at 7 PM Denver, including the UTC Sunday", () => {
    expect(slotIdFromScheduledAt(slotStartInstant("2027-01-02", "morning").toISOString())).toBe("morning");
    expect(slotIdFromScheduledAt(slotEndInstant("2027-03-20", "morning").toISOString())).toBe("morning");
    expect(slotIdFromScheduledAt(slotStartInstant("2027-01-02", "evening").toISOString())).toBe("evening");
    expect(slotIdFromScheduledAt(slotEndInstant("2027-01-02", "evening").toISOString())).toBe("evening");
    expect(slotIdFromScheduledAt(slotStartInstant("2027-03-20", "evening").toISOString())).toBe("evening");
    expect(sessionStartLabel({ scheduledAt: slotStartInstant("2027-01-02", "morning").toISOString() })).toMatch(
      /8:00 AM/,
    );
    expect(sessionStartLabel({ scheduledAt: slotStartInstant("2027-01-02", "evening").toISOString() })).toMatch(
      /7:00 PM/,
    );
  });

  it("prefers a squad slot so two Saturday tables stay distinct", () => {
    expect(sessionStartLabel({ timeslotId: "morning", timeslotLabel: "8 AM-11 AM" })).toBe("8 AM-11 AM");
    expect(sessionStartLabel({ timeslotId: "afternoon" })).toBe("Afternoon");
    expect(sessionStartLabel({ scheduledAt: "2027-01-09T16:00:00.000Z" })).toMatch(/Morning|Afternoon|Evening/);
  });
});
