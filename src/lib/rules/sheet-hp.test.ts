import { describe, expect, it } from "vitest";
import { applyDamage, applyHeal, grantTempHp } from "./sheet-hp";

describe("table hit points", () => {
  it("lets temporary hit points take damage first", () => {
    expect(applyDamage(12, 5, 3)).toEqual({ currentHp: 12, tempHp: 2 });
    expect(applyDamage(12, 5, 8)).toEqual({ currentHp: 9, tempHp: 0 });
    expect(applyDamage(4, 0, 10)).toEqual({ currentHp: 0, tempHp: 0 });
  });

  it("heals up to the maximum and ignores a negative amount", () => {
    expect(applyHeal(4, 12, 5)).toBe(9);
    expect(applyHeal(10, 12, 9)).toBe(12);
    expect(applyHeal(7, 12, -3)).toBe(7);
  });

  it("keeps the higher temporary hit point grant", () => {
    expect(grantTempHp(4, 7)).toBe(7);
    expect(grantTempHp(7, 4)).toBe(7);
    expect(grantTempHp(0, 5)).toBe(5);
  });
});
