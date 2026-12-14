import { describe, expect, it } from "vitest";
import { classMaxHp, hitDieFixed, levelHitPoints } from "./hit-points";
import { hitDieHeal } from "./rests";

describe("hit points", () => {
  it("uses the full die at the first level and the fixed die after that", () => {
    expect(hitDieFixed(10)).toBe(6);
    expect(hitDieFixed(8)).toBe(5);
    expect(levelHitPoints({ sides: 10, conMod: 2, levelIndex: 0 })).toBe(12);
    expect(levelHitPoints({ sides: 10, conMod: -3, levelIndex: 1 })).toBe(3);
    expect(levelHitPoints({ sides: 6, conMod: -5, levelIndex: 1 })).toBe(1);
    const levelOne = classMaxHp({ sides: 10, level: 1, conMod: 1, tough: false, dwarf: false });
    expect(levelOne).toBe(11);
    expect(classMaxHp({ sides: 10, level: 0, conMod: 1, tough: false, dwarf: false })).toBe(levelOne);
    const two = classMaxHp({ sides: 10, level: 2, conMod: 1, tough: true, dwarf: true });
    expect(two).toBe(11 + 7 + 4 + 2);
    const twenty = classMaxHp({ sides: 8, level: 20, conMod: 0, tough: false, dwarf: false });
    expect(classMaxHp({ sides: 8, level: 30, conMod: 0, tough: false, dwarf: false })).toBe(twenty);
  });

  it("heals at least 1 after a negative Constitution modifier", () => {
    expect(hitDieHeal({ sides: 8, conMod: -5, mode: "average" })).toEqual({
      heal: 1,
      detail: "average 5 - 5 = 1",
    });
    expect(hitDieHeal({ sides: 8, conMod: 2, mode: "roll", roll: 3 })).toEqual({
      heal: 5,
      detail: "rolled 3 + 2 = 5",
    });
  });
});
