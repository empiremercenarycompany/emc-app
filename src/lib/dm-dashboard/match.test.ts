import { describe, expect, it } from "vitest";
import { matchName, matchSession } from "./match";

const squads = [
  { id: "rbm", name: "RBM" },
  { id: "ccc", name: "CCC" },
];

describe("squad alias matching", () => {
  it.each([
    ["RBM", "rbm"],
    ["rbm", "rbm"],
    ["RBMS", "rbm"],
    ["rbms", "rbm"],
    ["R.B.M.S.", "rbm"],
    ["Red Bull Monster Squad", "rbm"],
    ["red bull monster squad", "rbm"],
    ["Red-Bull Monster Squad", "rbm"],
    ["Red Bull Monster", "rbm"],
    ["RED BULL MONSTER", "rbm"],
    ["CCC", "ccc"],
    ["ccc", "ccc"],
    ["Cold Cut Crew", "ccc"],
    ["cold cut crew", "ccc"],
    ["Cold-Cut Crew", "ccc"],
    ["Cold Cut", "ccc"],
    ["COLD CUT", "ccc"],
  ])("maps %s to the stored squad", (query, id) => {
    expect(matchName(query, squads)?.id).toBe(id);
  });

  it("matches a squad stored under its full name or short code", () => {
    expect(matchName("RBM", [{ id: "full", name: "Red Bull Monster Squad" }])?.id).toBe("full");
    expect(matchName("RBMS", [{ id: "full", name: "Red Bull Monster" }])?.id).toBe("full");
    expect(matchName("Cold Cut Crew", [{ id: "ccc", name: "CCC" }])?.id).toBe("ccc");
    expect(matchName("CCC", [{ id: "full", name: "Cold Cut Crew" }])?.id).toBe("full");
  });

  it("still fails an unknown squad name", () => {
    expect(matchName("No Such Squad", squads)).toBeNull();
    expect(matchName("Moonlit Badgers", squads)).toBeNull();
    const result = matchSession(
      { sessionDate: "2032-01-03", startTime: "1:00 PM", squads: ["Moonlit Badgers"] },
      [{ id: "sess", title: "Copper Workshop", sessionDate: "2032-01-03", scheduledAt: "2032-01-03T20:00:00.000Z", squadId: "rbm" }],
      squads,
    );
    expect(result).toEqual({ error: "One or more squads in the prep could not be matched." });
  });
});
