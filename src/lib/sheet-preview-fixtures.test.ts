import { describe, expect, it } from "vitest";
import { buildCombatSheet } from "@/lib/rules/sheet-math";
import { sheetPreviewFixture } from "./sheet-preview-fixtures";

describe("local sheet preview fixtures", () => {
  it("builds a level 3 fighter and a level 3 druid", () => {
    const fighter = sheetPreviewFixture("Rook Ashvale");
    const druid = sheetPreviewFixture("Sera Moss");
    expect(fighter?.level).toBe(3);
    expect(druid?.level).toBe(3);
    const martial = buildCombatSheet(fighter!.combat);
    const caster = buildCombatSheet(druid!.combat);
    expect(martial.rankLine).toContain("Champion");
    expect(martial.attacks.some((attack) => attack.name === "Greatsword")).toBe(true);
    expect(martial.counters.some((row) => row.id === "second_wind")).toBe(true);
    expect(caster.spells?.saveDc).toBeGreaterThan(10);
    expect(caster.spells?.spells.some((spell) => spell.name === "Cure Wounds")).toBe(true);
    expect(caster.play.knownCantrips).toEqual(["Druidcraft", "Shillelagh"]);
    expect(caster.spells?.spells.some((spell) => spell.name === "Moonbeam")).toBe(true);
    expect(caster.attacks.some((attack) => attack.name === "Scimitar")).toBe(true);
    expect(caster.counters.some((row) => row.id === "wild_shape")).toBe(true);
  });
});
