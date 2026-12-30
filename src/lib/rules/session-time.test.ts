import { describe, expect, it } from "vitest";
import { dayPartFromHour, sessionStartLabel, slotIdFromScheduledAt } from "./session-time";
import { slotEndInstant, slotStartInstant } from "./slot-window";

describe("session start labels", () => {
  it("names morning, afternoon, and evening from the hour", () => {
    expect(dayPartFromHour(9)).toBe("Morning");
    expect(dayPartFromHour(13)).toBe("Afternoon");
    expect(dayPartFromHour(14)).toBe("Afternoon");
    expect(dayPartFromHour(19)).toBe("Evening");
    expect(dayPartFromHour(20)).toBe("Evening");
    expect(dayPartFromHour(23)).toBe("Evening");
  });

  it("matches the evening slot from 8 PM and 11 PM Denver, including the UTC Sunday", () => {
    expect(slotIdFromScheduledAt(slotStartInstant("2027-01-02", "evening").toISOString())).toBe("evening");
    expect(slotIdFromScheduledAt(slotEndInstant("2027-01-02", "evening").toISOString())).toBe("evening");
    expect(slotIdFromScheduledAt(slotStartInstant("2027-03-20", "evening").toISOString())).toBe("evening");
    expect(sessionStartLabel({ scheduledAt: slotStartInstant("2027-01-02", "evening").toISOString() })).toMatch(
      /8:00 PM/,
    );
  });

  it("prefers a squad slot so two Saturday tables stay distinct", () => {
    expect(sessionStartLabel({ timeslotId: "morning", timeslotLabel: "9 AM-12 PM" })).toBe("9 AM-12 PM");
    expect(sessionStartLabel({ timeslotId: "afternoon" })).toBe("Afternoon");
    expect(sessionStartLabel({ scheduledAt: "2027-01-09T16:00:00.000Z" })).toMatch(/Morning|Afternoon|Evening/);
  });
});
