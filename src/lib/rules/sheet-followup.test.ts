import { describe, expect, it } from "vitest";
import { FIGHTING_STYLES, featRule } from "./feat-rules";
import { secondWindUses } from "./feature-uses";
import { longRestHitDice } from "./rests";
import { FIGHTER_KITS, soldierKits } from "./equipment-kits";
import { weaponById, weaponProperties } from "./weapons";
import { level0SpeciesTraits } from "./species-traits";
import { normalizePlay } from "./play-state";
import { buildCombatSheet, missingClassWarning, type CombatInput } from "./sheet-math";
import type { AbilityScores } from "./starting-array";

const EIGHTS: AbilityScores = {
  strength: 8,
  dexterity: 8,
  constitution: 8,
  intelligence: 8,
  wisdom: 8,
  charisma: 8,
};

function input(partial: Partial<CombatInput> & Pick<CombatInput, "className" | "level" | "scores">): CombatInput {
  return {
    rank: "Recruit",
    subclassName: null,
    inducted: false,
    species: "human",
    speciesOption: null,
    originFeat: null,
    humanFeat: null,
    featNames: null,
    backgroundId: null,
    toolId: null,
    grantedLanguages: null,
    grantedWeapons: null,
    skillIds: [],
    recordedAttacks: null,
    recordedSpells: null,
    recordedAc: null,
    recordedSpeed: null,
    initiativeExtra: 0,
    initiativeNote: null,
    backgroundBonus: null,
    play: null,
    ...partial,
  };
}

describe("class warning", () => {
  it("warns when someone is inducted or level 3 or higher with no class", () => {
    const warning = missingClassWarning({ className: null, inducted: true, level: 3 });
    expect(warning).toMatch(/townsperson baseline/i);
    const sheet = buildCombatSheet(input({ className: null, level: 3, inducted: true, scores: EIGHTS }));
    expect(sheet.rankLine).toBe("Inducted");
    expect(sheet.shownLevel).toBe(3);
    expect(sheet.maxHp).toBe(5);
    expect(sheet.classWarning).toMatch(/No class is set/);
    expect(missingClassWarning({ className: "Fighter", inducted: true, level: 3 })).toBeNull();
  });
});

describe("fighter resources and gear", () => {
  it("uses the second wind table and does not invent armor", () => {
    expect(secondWindUses(1)).toBe(2);
    expect(secondWindUses(3)).toBe(2);
    expect(secondWindUses(4)).toBe(3);
    expect(secondWindUses(9)).toBe(3);
    expect(secondWindUses(10)).toBe(4);
    const bare = buildCombatSheet(input({ className: "Fighter", level: 3, inducted: true, scores: { ...EIGHTS, strength: 16, dexterity: 14 } }));
    expect(bare.attacks.map((attack) => attack.name)).toEqual(["Unarmed strike"]);
    expect(bare.ac).toBe(12);
    expect(bare.masteryOpen).toBe(true);
    expect(bare.styleOpen).toBe(true);
    const armed = buildCombatSheet(
      input({
        className: "Fighter",
        level: 3,
        inducted: true,
        scores: { ...EIGHTS, strength: 16 },
        play: { fighterKit: "a", armorId: "chain_mail", weaponIds: ["greatsword", "flail", "javelin", "unarmed"], shield: false },
      }),
    );
    expect(armed.armorId).toBe("chain_mail");
    expect(armed.ac).toBe(16);
    expect(armed.attacks.map((attack) => attack.name)).toEqual(["Greatsword", "Flail", "Javelin", "Unarmed strike"]);
    expect(armed.attacks[0]?.properties).toContain("Two-Handed");
  });

  it("lists only the SRD fighting styles and the verified packages", () => {
    expect(FIGHTING_STYLES).toEqual(["Archery", "Defense", "Great Weapon Fighting", "Two-Weapon Fighting"]);
    expect(FIGHTER_KITS.map((kit) => kit.gp)).toEqual([4, 11, 155]);
    expect(FIGHTER_KITS[0]?.gear).toEqual(["Chain mail", "Greatsword", "Flail", "8 javelins", "Dungeoneer's pack"]);
    expect(soldierKits("Dice set")[0]?.gear).toContain("Dice set");
    expect(soldierKits("Dice set")[1]?.gp).toBe(50);
  });
});

describe("rests, death, and origin text", () => {
  it("restores every spent hit die on a long rest", () => {
    expect(longRestHitDice(3, 0)).toBe(3);
    expect(longRestHitDice(4, 1)).toBe(4);
    expect(longRestHitDice(1, 0)).toBe(1);
    expect(longRestHitDice(4, 4)).toBe(4);
    expect(longRestHitDice(0, 0)).toBe(0);
  });

  it("treats exhaustion 6 as death", () => {
    expect(normalizePlay({ exhaustion: 6 }).dead).toBe(true);
    expect(normalizePlay({ deathFailures: 3 }).dead).toBe(true);
    expect(normalizePlay({ exhaustion: 5 }).dead).toBe(false);
    const play = normalizePlay({
      conditions: ["Poisoned", "NotACondition", "blinded"],
      featureUses: { second_wind: 1, "Bad Key": 3, ok: 2 },
      currentHp: -4,
      inspiration: "yes",
    });
    expect(play.conditions).toEqual(["poisoned", "blinded"]);
    expect(play.featureUses).toEqual({ second_wind: 1, ok: 2 });
    expect(play.currentHp).toBe(0);
    expect(play.inspiration).toBe(false);
  });

  it("uses the 2024 alert, human, champion, and firearm lines", () => {
    expect(featRule("Alert")?.text).toMatch(/Immediately after you roll Initiative/);
    expect(featRule("Alert")?.text).toMatch(/Incapacitated/);
    const human = level0SpeciesTraits("human").map((trait) => `${trait.name}: ${trait.text}`).join(" ");
    expect(human).toMatch(/Resourceful: You gain Heroic Inspiration/);
    expect(human).toMatch(/Skillful: You gain proficiency in one skill/);
    expect(human).toMatch(/Versatile: You gain an Origin feat/);
    const champion = buildCombatSheet(
      input({
        className: "Fighter",
        subclassName: "Champion",
        level: 3,
        inducted: true,
        scores: EIGHTS,
        skillIds: ["athletics"],
      }),
    );
    expect(champion.rankLine).toContain("Champion");
    expect(champion.remarkableAthlete).toBe(true);
    expect(champion.initiativeDetail).toMatch(/Advantage from Remarkable Athlete/);
    const musket = weaponById("musket");
    const pistol = weaponById("pistol");
    expect(musket && weaponProperties(musket)).toContain("Ammunition (range 40/120; bullet)");
    expect(musket && weaponProperties(musket)).toContain("Loading");
    expect(musket && weaponProperties(musket)).toContain("Two-Handed");
    expect(pistol && weaponProperties(pistol)).toContain("Ammunition (range 30/90; bullet)");
    expect(pistol && weaponProperties(pistol)).toContain("Loading");
  });
});
