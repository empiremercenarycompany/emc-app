import { describe, expect, it } from "vitest";
import { musterActiveSession, musterActiveSquad } from "./muster-pick";

describe("muster session and squad picks", () => {
  it("lets a squad-only change keep the new squad", () => {
    expect(
      musterActiveSquad({
        picked: "squad",
        requestedSquad: "squad-b",
        sessionSquad: "squad-a",
        fallback: "squad-a",
      }),
    ).toBe("squad-b");
    expect(
      musterActiveSession({
        sessionId: "session-a",
        sessionSquad: "squad-a",
        squadId: "squad-b",
        sessionParam: "session-a",
      }),
    ).toBe("");
  });

  it("lets a session pick bring its own squad", () => {
    expect(
      musterActiveSquad({
        picked: "session",
        requestedSquad: "squad-a",
        sessionSquad: "squad-b",
        fallback: "squad-a",
      }),
    ).toBe("squad-b");
  });
});
