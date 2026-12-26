import { describe, expect, it } from "vitest";
import { armorClassParts } from "./armor";

describe("armor class", () => {
  it("lets a barbarian keep Unarmored Defense with a shield", () => {
    const ac = armorClassParts({
      dexMod: 2,
      conMod: 3,
      wisMod: 0,
      armor: null,
      shield: true,
      unarmored: "barbarian",
      defense: false,
    });
    expect(ac.total).toBe(17);
    expect(ac.detail).toContain("shield 2");
  });

  it("drops Monk Unarmored Defense while a shield is wielded", () => {
    const open = armorClassParts({
      dexMod: 3,
      conMod: 1,
      wisMod: 2,
      armor: null,
      shield: false,
      unarmored: "monk",
      defense: false,
    });
    expect(open.total).toBe(15);
    const shielded = armorClassParts({
      dexMod: 3,
      conMod: 1,
      wisMod: 2,
      armor: null,
      shield: true,
      unarmored: "monk",
      defense: false,
    });
    expect(shielded.total).toBe(15);
    expect(shielded.detail).toContain("shield");
    expect(shielded.detail).not.toContain("Wisdom");
  });
});
