import { describe, expect, it } from "vitest";
import { dayPartFromHour, sessionStartLabel } from "./session-time";

describe("session start labels", () => {
  it("names morning, afternoon, and evening from the hour", () => {
    expect(dayPartFromHour(9)).toBe("Morning");
    expect(dayPartFromHour(13)).toBe("Afternoon");
    expect(dayPartFromHour(14)).toBe("Afternoon");
    expect(dayPartFromHour(19)).toBe("Evening");
  });

  it("prefers a squad slot so two Saturday tables stay distinct", () => {
    expect(sessionStartLabel({ timeslotId: "morning", timeslotLabel: "9 AM-12 PM" })).toBe("9 AM-12 PM");
    expect(sessionStartLabel({ timeslotId: "afternoon" })).toBe("Afternoon");
    expect(sessionStartLabel({ scheduledAt: "2027-01-09T16:00:00.000Z" })).toMatch(/Morning|Afternoon|Evening/);
  });
});
