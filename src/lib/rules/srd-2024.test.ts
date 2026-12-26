import { describe, expect, it } from "vitest";
import roster from "../../../supabase/seed/roster.json";
import { classByName, subclassByName } from "./classes";
import { CONDITIONS, INSPIRATION_TEXT } from "./feat-rules";
import { featureCounters, rechargeCounters, secondWindUses, spendAmount } from "./feature-uses";
import { buildCombatSheet, type CombatInput } from "./sheet-math";
import { SPELLS } from "./spells";
import type { AbilityScores } from "./starting-array";

const SCORES: AbilityScores = {
  strength: 16,
  dexterity: 16,
  constitution: 14,
  intelligence: 10,
  wisdom: 14,
  charisma: 12,
};

function input(partial: Partial<CombatInput> & Pick<CombatInput, "className" | "level" | "scores">): CombatInput {
  return {
    rank: "Recruit",
    subclassName: null,
    inducted: true,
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

describe("2024 resource recovery", () => {
  it("restores one Second Wind use on a short rest", () => {
    expect(secondWindUses(3)).toBe(2);
    const fighter = featureCounters("fighter", 3, { second_wind: 0 }, { proficiency: 2, dexMod: 1 });
    expect(fighter.find((row) => row.id === "second_wind")).toMatchObject({ max: 2, remaining: 0, shortGain: 1 });
    expect(rechargeCounters(fighter, { second_wind: 0 }, "short").second_wind).toBe(1);
    expect(rechargeCounters(fighter, { second_wind: 0 }, "long").second_wind).toBe(2);
    expect(rechargeCounters(fighter, { second_wind: 1, action_surge: 0 }, "short").action_surge).toBe(1);
  });

  it("tracks Lay on Hands, Channel Divinity, Wild Shape, and free Hunter's Mark", () => {
    const paladin = featureCounters("paladin", 3, {}, { proficiency: 2, dexMod: 1 });
    expect(paladin.find((row) => row.id === "lay_on_hands")).toMatchObject({ max: 15, remaining: 15, recharge: "long" });
    expect(paladin.find((row) => row.id === "channel_divinity")).toMatchObject({ max: 2, shortGain: 1 });
    expect(spendAmount({ lay_on_hands: 15 }, paladin, "lay_on_hands", 5)?.lay_on_hands).toBe(10);
    expect(rechargeCounters(paladin, { channel_divinity: 0 }, "short").channel_divinity).toBe(1);

    const druid = featureCounters("druid", 2, { wild_shape: 0 }, { proficiency: 2, dexMod: 1 });
    expect(druid.find((row) => row.id === "wild_shape")).toMatchObject({ max: 2, shortGain: 1 });
    expect(rechargeCounters(druid, { wild_shape: 0 }, "short").wild_shape).toBe(1);

    const ranger = featureCounters("ranger", 1, {}, { proficiency: 2, dexMod: 2 });
    expect(ranger.find((row) => row.id === "hunters_mark")).toMatchObject({ max: 2, recharge: "long" });
    expect(featureCounters("ranger", 5, {}, { proficiency: 3, dexMod: 2 }).find((row) => row.id === "hunters_mark")?.max).toBe(3);
  });
});

describe("2024 sheet math", () => {
  it("ignores recorded AC and Speed so ability and armor changes still apply", () => {
    const officer = roster.characters.find((row) => row.name === "Valthar Brightlance");
    expect(officer).toBeTruthy();
    const frozen = buildCombatSheet(
      input({
        className: officer!.className,
        level: officer!.level,
        scores: officer!.scores,
        recordedAc: officer!.ac,
        recordedSpeed: 99,
      }),
    );
    expect(frozen.ac).not.toBe(officer!.ac);
    expect(frozen.speed).not.toBe(99);
    expect(frozen.acDetail).not.toMatch(/Recorded on the card/);
    expect(frozen.speedDetail).not.toMatch(/Recorded on the card/);
    const raised = buildCombatSheet(
      input({
        className: "Paladin",
        level: 2,
        scores: { ...officer!.scores, dexterity: officer!.scores.dexterity + 2 },
        recordedAc: officer!.ac,
        recordedSpeed: 30,
        play: { armorId: "chain_mail", shield: true },
      }),
    );
    expect(raised.ac).toBe(18);
    expect(raised.speed).toBe(30);
  });

  it("does not apply Monk Unarmored Defense with a shield", () => {
    const monk = buildCombatSheet(
      input({
        className: "Monk",
        level: 2,
        scores: SCORES,
        play: { shield: true },
      }),
    );
    expect(monk.ac).toBe(15);
    expect(monk.acDetail).not.toContain("Wisdom");
    expect(monk.speed).toBe(30);
  });

  it("uses the higher unarmed die for a Monk with Brawler", () => {
    const monk = buildCombatSheet(
      input({
        className: "Monk",
        level: 1,
        scores: SCORES,
        featNames: ["Brawler"],
      }),
    );
    expect(monk.attacks[0]?.damage).toMatch(/1d6/);
    const brawler = buildCombatSheet(
      input({
        className: "Fighter",
        level: 1,
        scores: SCORES,
        featNames: ["Brawler"],
      }),
    );
    expect(brawler.attacks[0]?.damage).toMatch(/1d4/);
  });

  it("shows one-hand and two-hand damage for versatile weapons", () => {
    const fighter = buildCombatSheet(
      input({
        className: "Fighter",
        level: 1,
        scores: SCORES,
        play: { weaponIds: ["longsword"] },
      }),
    );
    expect(fighter.attacks[0]?.damage).toMatch(/1d8/);
    expect(fighter.attacks[0]?.note).toMatch(/One hand: 1d8/);
    expect(fighter.attacks[0]?.note).toMatch(/Two hands: 1d10/);
  });

  it("lets chosen weapons replace recorded attacks while keeping special recorded attacks", () => {
    const monk = buildCombatSheet(
      input({
        className: "Monk",
        level: 3,
        scores: SCORES,
        recordedAttacks: ["Flurry of Blows", "Quarterstaff"],
        play: { weaponIds: ["shortsword"] },
      }),
    );
    expect(monk.attacks.map((attack) => attack.name)).toEqual(["Flurry of Blows", "Shortsword"]);
    expect(monk.weaponChoices.length).toBeGreaterThan(1);
  });

  it("marks Lightning Vessel, Mystic Brews, and Phantom as homebrew", () => {
    expect(subclassByName(classByName("Barbarian")!, "Lightning Vessel")?.homebrew).toBe(true);
    expect(subclassByName(classByName("Monk")!, "Mystic Brews")?.homebrew).toBe(true);
    expect(subclassByName(classByName("Rogue")!, "Phantom")?.homebrew).toBe(true);
    expect(subclassByName(classByName("Fighter")!, "Champion")?.homebrew).toBeFalsy();
    const phantom = buildCombatSheet(input({ className: "Rogue", subclassName: "Phantom", level: 3, scores: SCORES }));
    expect(phantom.subclassHomebrew).toBe(true);
  });
});

describe("2024 wording", () => {
  it("uses SRD 5.2 lines for Inspiration, Grappled, Rage, Frenzy, Smite, and Hunter's Prey", () => {
    expect(INSPIRATION_TEXT).toMatch(/any die/);
    expect(INSPIRATION_TEXT).not.toMatch(/d20 test/);
    expect(CONDITIONS.find((row) => row.id === "grappled")?.text).toMatch(/other than the grappler/);
    const barbarian = classByName("Barbarian");
    expect(barbarian?.features.find((row) => row.name === "Rage")?.text).toMatch(/Incapacitated/);
    expect(barbarian?.features.find((row) => row.name === "Rage")?.text).toMatch(/bonus action/);
    expect(barbarian?.subclasses.find((row) => row.id === "berserker")?.features[0]?.text).toMatch(/d6s equal to your Rage Damage bonus/);
    expect(SPELLS.find((spell) => spell.name === "Catalytic Strike")?.text).toMatch(/Bonus action/);
    expect(SPELLS.find((spell) => spell.name === "Catalytic Strike")?.text).toMatch(/Unarmed Strike/);
    const hunter = classByName("Ranger")?.subclasses.find((row) => row.id === "hunter");
    expect(hunter?.features.find((row) => row.name === "Hunter's Prey")?.text).toMatch(/Horde Breaker/);
    expect(hunter?.features.find((row) => row.name === "Hunter's Prey")?.text).toMatch(/Colossus Slayer/);
  });
});
