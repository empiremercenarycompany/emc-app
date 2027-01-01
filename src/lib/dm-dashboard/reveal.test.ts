import { describe, expect, it } from "vitest";
import { revealRecipients } from "./reveal";
import { matchName, matchSession } from "./match";

describe("attendee reveals", () => {
  it("reveals only to present characters at the selected table", () => {
    const result = revealRecipients({
      attendance: [
        { characterId: "a", squadId: "s1" },
        { characterId: "b", squadId: "s2" },
      ],
      tableCharacterIds: ["a", "c"],
    });
    expect(result).toEqual({ ok: true, characterIds: ["a"] });
  });

  it("rejects an empty attendance list and an absent recipient", () => {
    expect(revealRecipients({ attendance: [], tableCharacterIds: ["a"] }).ok).toBe(false);
    expect(
      revealRecipients({
        attendance: [{ characterId: "a", squadId: "s1" }],
        tableCharacterIds: ["a"],
        selectedCharacterId: "c",
      }).ok,
    ).toBe(false);
  });
});

describe("session match", () => {
  it("matches one session by date, start time, and squad", () => {
    const result = matchSession(
      { sessionDate: "2032-01-03", startTime: "1:00 PM", squads: ["Test Squad"] },
      [
        { id: "sess", title: "Copper", sessionDate: "2032-01-03", scheduledAt: "2032-01-03T20:00:00.000Z", squadId: "sq" },
        { id: "late", title: "Evening", sessionDate: "2032-01-03", scheduledAt: "2032-01-04T02:00:00.000Z", squadId: "sq2" },
        { id: "open", title: "Open", sessionDate: "2032-01-03", scheduledAt: "2032-01-03T20:00:00.000Z", squadId: null },
      ],
      [{ id: "sq", name: "Test Squad" }],
    );
    expect(result).toEqual({ sessionId: "sess", squadIds: ["sq"] });
  });

  it("does not let a squadless session or an unknown squad match every table", () => {
    const sessions = [
      { id: "a", title: "A", sessionDate: "2032-01-03", scheduledAt: "2032-01-03T20:00:00.000Z", squadId: "sq" },
      { id: "b", title: "B", sessionDate: "2032-01-03", scheduledAt: "2032-01-03T20:00:00.000Z", squadId: null },
    ];
    expect("error" in matchSession({ sessionDate: "2032-01-03", startTime: "1:00 PM", squads: ["Missing"] }, sessions, [{ id: "sq", name: "Test Squad" }])).toBe(true);
    expect("error" in matchSession({ sessionDate: "2032-01-03", startTime: "1:00 PM", squads: [] }, sessions, [])).toBe(true);
  });

  it("matches a squad by full name or abbreviation, ignoring case", () => {
    const squads = [{ id: "ccc", name: "CCC" }, { id: "rbm", name: "RBM" }];
    expect(matchName("cold cut crew", squads)?.id).toBe("ccc");
    expect(matchName("RED BULL MONSTER", squads)?.id).toBe("rbm");
    expect(matchName("rbm", squads)?.id).toBe("rbm");
    expect(matchName("RBMS", squads)?.id).toBe("rbm");
    expect(matchName("Red Bull Monster Squad", squads)?.id).toBe("rbm");
    expect(matchName("Red Bull Monster Squad", [{ id: "rbm", name: "Red Bull Monster" }])?.id).toBe("rbm");
  });

  it("attaches Sessions all to every session that day", () => {
    const result = matchSession(
      { sessionDate: "2032-01-03", startTime: null, squads: [], sessionsAll: true },
      [
        { id: "a", title: "A", sessionDate: "2032-01-03", scheduledAt: "2032-01-03T20:00:00.000Z", squadId: "sq" },
        { id: "b", title: "B", sessionDate: "2032-01-03", scheduledAt: "2032-01-04T02:00:00.000Z", squadId: null },
      ],
      [],
    );
    expect(result).toEqual({ sessionIds: ["a", "b"], squadIds: [] });
  });
});
