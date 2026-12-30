import { describe, expect, it } from "vitest";
import { revealRecipients } from "./reveal";
import { matchSession } from "./match";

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
  it("matches one session by date and squad", () => {
    const result = matchSession(
      { sessionDate: "2032-01-03", startTime: "1:00 PM", squads: ["Test Squad"] },
      [{ id: "sess", title: "Copper", sessionDate: "2032-01-03", scheduledAt: null, squadId: "sq" }],
      [{ id: "sq", name: "Test Squad" }],
    );
    expect(result).toEqual({ sessionId: "sess", squadIds: ["sq"] });
  });

  it("refuses an ambiguous date", () => {
    const result = matchSession(
      { sessionDate: "2032-01-03", startTime: "1:00 PM", squads: [] },
      [
        { id: "a", title: "A", sessionDate: "2032-01-03", scheduledAt: null, squadId: null },
        { id: "b", title: "B", sessionDate: "2032-01-03", scheduledAt: null, squadId: null },
      ],
      [],
    );
    expect("error" in result).toBe(true);
  });
});
