import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { INFERNI_EYES, TRAIT_LABELS } from "./pending-names";
import { gatedSpeciesTraits, level0SpeciesTraits, speciesTraitsAt } from "./species-traits";

describe("level 0 species traits", () => {
  it("gives every species its level 0 set and keeps level 3 and 5 traits gated", () => {
    expect(level0SpeciesTraits("human").map((trait) => trait.id)).toEqual(["resourceful", "skillful", "versatile"]);
    expect(level0SpeciesTraits("dwarf").map((trait) => trait.id)).toEqual([
      "darkvision",
      "dwarven_resilience",
      "dwarven_toughness",
      "stonecunning",
    ]);
    expect(level0SpeciesTraits("goliath").map((trait) => trait.id)).not.toContain("large_form");
    expect(gatedSpeciesTraits("goliath", 1).map((trait) => trait.name)).toEqual(["Large Form"]);
    expect(speciesTraitsAt("goliath", 5).some((trait) => trait.id === "large_form")).toBe(true);
    expect(level0SpeciesTraits("dragonborn").map((trait) => trait.id)).not.toContain("draconic_flight");
    expect(level0SpeciesTraits("aasimar").map((trait) => trait.name)).toContain(TRAIT_LABELS.steadyBlood);
    expect(level0SpeciesTraits("aasimar").map((trait) => trait.id)).not.toContain("full_body_surge");
    expect(speciesTraitsAt("aasimar", 3).some((trait) => trait.name === TRAIT_LABELS.fullBodySurge)).toBe(true);
    expect(level0SpeciesTraits("tiefling", "flare").map((trait) => trait.name).join(" ")).toContain(TRAIT_LABELS.inheritedEdge);
    expect(level0SpeciesTraits("elf", "high").some((trait) => trait.text.includes("Deft hand-tricks."))).toBe(true);
    expect(speciesTraitsAt("elf", 1, "high").some((trait) => trait.text.includes("charged objects"))).toBe(false);
    expect(speciesTraitsAt("elf", 3, "high").some((trait) => trait.text.includes("charged objects and stored energy"))).toBe(true);
    expect(speciesTraitsAt("elf", 3, "high").some((trait) => /people|spells/i.test(trait.text))).toBe(false);
  });

  it("keeps the final Batch E labels", () => {
    expect(TRAIT_LABELS).toEqual({
      inheritedEdge: "Inherited Edge",
      steadyBlood: "Steady Blood",
      fullBodySurge: "Full-Body Surge",
    });
    expect(INFERNI_EYES).toBe("eyes that catch and throw back the light");
    const presence = level0SpeciesTraits("tiefling").find((trait) => trait.id === "otherworldly_presence");
    expect(presence?.text).toContain(INFERNI_EYES);
    expect(presence?.text).not.toMatch(/glow|iris|burning stare/i);
    expect(level0SpeciesTraits("aasimar").some((trait) => trait.name === "Steady Blood")).toBe(true);
    expect(speciesTraitsAt("aasimar", 3).some((trait) => trait.name === "Full-Body Surge")).toBe(true);
    const labels = readFileSync(path.join(__dirname, "pending-names.ts"), "utf8");
    expect(labels).not.toMatch(/provisional/i);
  });
});
