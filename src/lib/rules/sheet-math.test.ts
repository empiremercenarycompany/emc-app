import { describe, expect, it } from "vitest";
import roster from "../../../supabase/seed/roster.json";
import { buildCombatSheet, sheetIdentity, type CombatInput } from "./sheet-math";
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

describe("sheet identity", () => {
  it("keeps a townsperson on the not-yet-inducted line", () => {
    expect(sheetIdentity({ rank: "Recruit", className: null, inducted: false, level: 1 })).toEqual({
      shownLevel: 0,
      rankLine: "Recruit · Not yet inducted",
    });
  });

  it("drops the not-yet-inducted line once a class or induction is on the card", () => {
    expect(sheetIdentity({ rank: "Recruit", className: "Fighter", inducted: true, level: 3 }).rankLine).toBe("Recruit · Fighter");
    expect(sheetIdentity({ rank: "Recruit", className: null, inducted: true, level: 1 }).rankLine).toBe("Inducted");
    expect(sheetIdentity({ rank: "Recruit", className: "Fighter", inducted: false, level: 1 }).rankLine).not.toMatch(/not yet inducted/i);
  });
});

describe("hit points and hit dice", () => {
  it("keeps the townsperson baseline when there is no class", () => {
    const sheet = buildCombatSheet(input({ className: null, level: 1, scores: EIGHTS }));
    expect(sheet.shownLevel).toBe(0);
    expect(sheet.maxHp).toBe(5);
    expect(sheet.hitDice).toBe("None");
    expect(sheet.hitDiceTotal).toBe(0);
  });

  it("scales a fighter from class hit die, level, and Constitution", () => {
    const sheet = buildCombatSheet(
      input({
        className: "Fighter",
        level: 3,
        inducted: true,
        scores: { ...EIGHTS, strength: 16 },
        skillIds: ["perception"],
      }),
    );
    expect(sheet.maxHp).toBe(19);
    expect(sheet.currentHp).toBe(19);
    expect(sheet.hitDice).toBe("3d10");
    expect(sheet.hitDiceLeft).toBe(3);
    expect(sheet.proficiency).toBe(2);
    expect(sheet.saves.find((save) => save.id === "strength")).toMatchObject({ proficient: true, modifier: 5 });
    expect(sheet.saves.find((save) => save.id === "constitution")).toMatchObject({ proficient: true, modifier: 1 });
    expect(sheet.saves.find((save) => save.id === "dexterity")).toMatchObject({ proficient: false, modifier: -1 });
    expect(sheet.saves).toHaveLength(6);
    expect(sheet.passivePerception).toBe(11);
    expect(sheet.passiveDetail).toContain("10 + Perception");
    expect(sheet.rankLine).not.toMatch(/not yet inducted/i);
    expect(sheet.attacks.map((attack) => attack.name)).toEqual(["Unarmed strike"]);
    expect(sheet.ac).toBe(9);
    expect(sheet.armorId).toBe("none");
    expect(sheet.masteryOpen).toBe(true);
    expect(sheet.counters.find((row) => row.id === "second_wind")?.max).toBe(2);
    expect(sheet.speedDetail).toContain("ft");
    expect(sheet.acDetail.length).toBeGreaterThan(0);
    expect(sheet.initiativeDetail).toContain("Dexterity");
  });

  it("adds Tough and Dwarven Toughness once per level", () => {
    const tough = buildCombatSheet(
      input({
        className: "Fighter",
        level: 2,
        inducted: true,
        originFeat: "Tough",
        scores: { ...EIGHTS, constitution: 14 },
      }),
    );
    expect(tough.maxHp).toBe(24);
    const dwarf = buildCombatSheet(
      input({
        className: "Fighter",
        level: 1,
        inducted: true,
        species: "dwarf",
        scores: { ...EIGHTS, constitution: 10 },
      }),
    );
    expect(dwarf.maxHp).toBe(11);
  });

  it("matches the officer cards", () => {
    const expected: Record<string, number> = {
      Alexandria: 13,
      Aligher: 13,
      David: 15,
      Earl: 24,
      Jadross: 23,
      "Valthar Brightlance": 24,
    };
    for (const row of roster.characters) {
      const sheet = buildCombatSheet(
        input({
          className: row.className,
          level: row.level,
          inducted: true,
          species: row.species,
          scores: row.scores,
          featNames: row.feats,
        }),
      );
      expect(sheet.maxHp, row.name).toBe(expected[row.name]);
    }
  });
});

describe("spellcasting", () => {
  it("shows the ranger card and hides it for a fighter", () => {
    const ranger = buildCombatSheet(
      input({
        className: "Ranger",
        level: 2,
        inducted: true,
        scores: { ...EIGHTS, wisdom: 14, dexterity: 16 },
      }),
    );
    expect(ranger.spells?.abilityLabel).toBe("Wisdom");
    expect(ranger.spells?.saveDc).toBe(12);
    expect(ranger.spells?.attack).toBe(4);
    expect(ranger.spells?.slots).toEqual([{ level: 1, total: 2 }]);
    expect(ranger.spells?.prepared).toBe(3);
    expect(ranger.spells?.spells.some((spell) => spell.name === "Hunter's Mark" && spell.always)).toBe(true);
    const fighter = buildCombatSheet(input({ className: "Fighter", level: 3, inducted: true, scores: EIGHTS }));
    expect(fighter.spells).toBeNull();
  });

  it("lists a non-caster's named spells without a slot table", () => {
    const rogue = buildCombatSheet(
      input({
        className: "Rogue",
        level: 2,
        inducted: true,
        scores: EIGHTS,
        recordedSpells: ["Druidcraft"],
      }),
    );
    expect(rogue.spells).toBeNull();
    expect(rogue.otherSpells.map((spell) => spell.name)).toEqual(["Druidcraft"]);
  });
});

describe("table facts", () => {
  it("raises proficiency at level 5 and shows species size and languages", () => {
    const sheet = buildCombatSheet(
      input({
        className: "Fighter",
        level: 5,
        inducted: true,
        species: "elf",
        speciesOption: "wood",
        grantedLanguages: ["goblin"],
        scores: EIGHTS,
      }),
    );
    expect(sheet.proficiency).toBe(3);
    expect(sheet.size).toBe("Medium");
    expect(sheet.languages).toEqual(["Common", "Goblin"]);
    expect(sheet.speed).toBe(35);
    expect(sheet.armorTraining).toContain("heavy armor");
    expect(sheet.weaponTraining).toContain("martial");
  });

  it("offers a gaming set when the past is a gaming background", () => {
    const sheet = buildCombatSheet(
      input({
        className: null,
        level: 1,
        scores: EIGHTS,
        backgroundId: "soldier",
        toolId: "dice",
        originFeat: "Savage Attacker",
      }),
    );
    expect(sheet.gamingChoice).toBe(true);
    expect(sheet.feats[0]?.name).toBe("Savage Attacker");
    expect(sheet.feats[0]?.text.length).toBeGreaterThan(20);
  });

  it("shows how the past placed ability increases", () => {
    const sheet = buildCombatSheet(
      input({
        className: "Fighter",
        level: 1,
        inducted: true,
        scores: { ...EIGHTS, strength: 12, constitution: 9 },
        backgroundBonus: { strength: 2, constitution: 1, dexterity: 0, intelligence: 0, wisdom: 0, charisma: 0 },
      }),
    );
    expect(sheet.abilityNotes.join(" ")).toContain("Strength: +2 from your past");
    expect(sheet.abilityNotes.join(" ")).toContain("+2 raised since you enlisted");
    expect(sheet.abilityNotes.join(" ")).toContain("Constitution: +1 from your past");
  });

  it("adds a custom attack and a granted spell", () => {
    const sheet = buildCombatSheet(
      input({
        className: "Bard",
        level: 3,
        inducted: true,
        scores: { ...EIGHTS, charisma: 16 },
        play: {
          customAttacks: [{ name: "Hand crossbow", toHit: 5, damage: "1d6+3", range: "30/120 ft" }],
          grantedSpells: ["Healing Word"],
        },
      }),
    );
    expect(sheet.attacks.some((attack) => attack.name === "Hand crossbow" && attack.range === "30/120 ft")).toBe(true);
    expect(sheet.spells?.spells.some((spell) => spell.name === "Healing Word")).toBe(true);
    expect(sheet.spells?.spells.some((spell) => spell.name === "Vicious Mockery")).toBe(true);
  });
});
