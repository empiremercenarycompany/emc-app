import { describe, expect, it } from "vitest";
import { EMPTY_PLAY } from "./play-state";
import { applyFighterKit, applySoldierKit, kitPickNeedsConfirm } from "./kit-apply";

describe("starting kit picker", () => {
  it("appends kit items and grants gold only once", () => {
    const noted = { ...EMPTY_PLAY, gear: ["A letter from home"], gp: 3 };
    const fighter = applyFighterKit(noted, "c");
    expect(fighter?.gear).toEqual(["A letter from home"]);
    expect(fighter?.gp).toBe(158);
    expect(fighter?.kitGoldGranted).toBe(true);
    const stacked = applySoldierKit(fighter!, "b", "Dice");
    expect(stacked?.gp).toBe(158);
    expect(stacked?.gear).toEqual(["A letter from home"]);
    const again = applyFighterKit(stacked!, "a");
    expect(again?.gp).toBe(158);
    expect(again?.gear).toContain("Chain mail");
    expect(again?.gear).toContain("A letter from home");
  });

  it("asks before replacing a kit or writing over personal notes", () => {
    expect(kitPickNeedsConfirm(EMPTY_PLAY, "fighter", "a")).toBe(false);
    expect(kitPickNeedsConfirm({ ...EMPTY_PLAY, gear: ["Rope"] }, "fighter", "a")).toBe(true);
    const picked = applyFighterKit(EMPTY_PLAY, "a")!;
    expect(kitPickNeedsConfirm(picked, "fighter", "b")).toBe(true);
    expect(kitPickNeedsConfirm(picked, "fighter", "a")).toBe(false);
  });
});
