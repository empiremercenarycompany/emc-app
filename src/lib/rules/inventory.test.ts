import { describe, expect, it } from "vitest";
import { gpEquivalent, gpTotalLabel } from "./coins";
import { attunedCount, carriedWeight, sourceLabel, type SheetItem } from "./inventory";

const mail: SheetItem = {
  id: "1",
  name: "Chain mail",
  quantity: 1,
  equipped: true,
  attuned: false,
  containerId: null,
  status: "held",
  source: "srd-5.2",
  kind: "mundane",
  weight: 55,
  requiresAttunement: false,
  container: false,
  armorId: "chain_mail",
  weaponId: null,
  shield: false,
};

describe("inventory math", () => {
  it("labels catalog source and totals weight and attunement", () => {
    expect(sourceLabel("srd-5.2")).toBe("Official 2024");
    expect(sourceLabel("homebrew")).toBe("Homebrew");
    expect(carriedWeight([mail, { ...mail, id: "2", status: "used", weight: 10 }])).toBe(55);
    expect(attunedCount([{ ...mail, attuned: true }, { ...mail, id: "2", attuned: true }])).toBe(2);
  });

  it("totals gp-equivalent from every coin", () => {
    expect(gpEquivalent({ cp: 3, sp: 6, ep: 0, gp: 14, pp: 0 })).toBe(14.63);
    expect(gpTotalLabel({ cp: 3, sp: 6, ep: 0, gp: 14, pp: 0 })).toBe("14.6");
  });
});
