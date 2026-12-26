import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { classByName, subclassByName, subclassFeaturesAt } from "./classes";
import { featureCounters, rageUses, rechargeCounters, spendUse, wailsUses } from "./feature-uses";
import { buildQuickActions } from "./quick-actions";
import { buildCombatSheet, type CombatInput } from "./sheet-math";
import { weaponFromName } from "./weapons";
import type { AbilityScores } from "./starting-array";

const ROOT = path.resolve(__dirname, "../../..");

const SCORES: AbilityScores = {
  strength: 16,
  dexterity: 16,
  constitution: 14,
  intelligence: 10,
  wisdom: 14,
  charisma: 8,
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

function filesIn(dir: string): string[] {
  const full = path.join(ROOT, dir);
  if (!statSync(full).isDirectory()) return [full];
  return readdirSync(full).flatMap((entry) => {
    if (entry === "node_modules" || entry === ".git" || entry === ".next") return [];
    const child = path.join(full, entry);
    if (statSync(child).isDirectory()) return filesIn(path.relative(ROOT, child));
    return [child];
  });
}

describe("level 3 subclasses", () => {
  it("matches subclass names case-insensitively and keeps more than one per class", () => {
    const monk = classByName("Monk");
    const rogue = classByName("rogue");
    const barbarian = classByName("Barbarian");
    const fighter = classByName("Fighter");
    expect(monk && subclassByName(monk, "warrior of mystic brews")?.id).toBe("mystic_brews");
    expect(monk && subclassByName(monk, "Open Hand")?.id).toBe("open_hand");
    expect(rogue && subclassByName(rogue, "PHANTOM")?.id).toBe("phantom");
    expect(rogue && subclassByName(rogue, "Thief")?.id).toBe("thief");
    expect(barbarian && subclassByName(barbarian, "path of the lightning vessel")?.id).toBe("lightning_vessel");
    expect(fighter && subclassByName(fighter, "Champion")?.id).toBe("champion");
    expect(monk && subclassFeaturesAt(monk, "Mystic Brews", 3).map((row) => row.name)).toEqual([
      "Bonus Proficiencies",
      "Drunken Technique",
    ]);
    expect(monk && subclassFeaturesAt(monk, "Mystic Brews", 3).some((row) => /brew pool|mystic brew potion/i.test(row.text))).toBe(false);
  });

  it("lists Champion, Phantom, Lightning Vessel, and Mystic Brews features on the sheet", () => {
    const champion = buildCombatSheet(input({ className: "Fighter", subclassName: "Champion", level: 3, scores: SCORES }));
    expect(champion.features.map((row) => row.name)).toEqual(expect.arrayContaining(["Improved Critical", "Remarkable Athlete"]));
    expect(champion.championBadges).toBe(true);
    expect(champion.critMin).toBe(19);

    const phantom = buildCombatSheet(input({ className: "Rogue", subclassName: "Phantom", level: 3, scores: SCORES }));
    expect(phantom.features.map((row) => row.name)).toEqual(expect.arrayContaining(["Whispers of the Dead", "Wails from the Grave"]));

    const vessel = buildCombatSheet(input({ className: "Barbarian", subclassName: "Lightning Vessel", level: 3, scores: SCORES }));
    expect(vessel.features.map((row) => row.name)).toEqual(
      expect.arrayContaining(["Primal Knowledge", "Galvanic Heart", "Electrified Chains", "Fulgurant Strike", "Lightning Step"]),
    );
    expect(vessel.features.find((row) => row.name === "Fulgurant Strike")?.text).toMatch(/See D&D Beyond sheet for Vessel Damage dice/);
    expect(vessel.vesselSaveDc).toBe(12);

    const monk = buildCombatSheet(input({ className: "Monk", subclassName: "Warrior of Mystic Brews", level: 3, scores: SCORES }));
    expect(monk.features.map((row) => row.name)).toEqual(
      expect.arrayContaining(["Uncanny Metabolism", "Patient Defense", "Drunken Technique", "Bonus Proficiencies"]),
    );
    expect(monk.features.find((row) => row.name === "Patient Defense")?.text).toMatch(/Disengage/);
    expect(monk.features.find((row) => row.name === "Patient Defense")?.text).toMatch(/Dodge/);
    expect(monk.focusSaveDc).toBe(12);
  });
});

describe("quick actions", () => {
  it("groups monk, rogue, barbarian, and fighter actions", () => {
    const monk = buildQuickActions({
      classId: "monk",
      subclassId: "mystic_brews",
      level: 3,
      proficiency: 2,
      dexMod: 3,
      wisMod: 2,
      conMod: 2,
      raging: false,
      whispersPick: null,
      recordedSpells: null,
      traits: [],
      species: "human",
      speciesOption: null,
      lightningArmor: false,
    });
    expect(monk.map((group) => group.id)).toEqual(["action", "bonus", "reaction", "free"]);
    expect(monk.find((group) => group.id === "bonus")?.items.map((item) => item.name)).toEqual(
      expect.arrayContaining(["Martial Arts", "Flurry of Blows", "Patient Defense", "Step of the Wind"]),
    );
    expect(monk.find((group) => group.id === "bonus")?.items.find((item) => item.id === "patient_defense")?.text).toMatch(/Drunken Technique/);
    expect(monk.find((group) => group.id === "free")?.items[0]?.badge).toBe("DC 12");

    const rogue = buildQuickActions({
      classId: "rogue",
      subclassId: "phantom",
      level: 3,
      proficiency: 2,
      dexMod: 3,
      wisMod: 1,
      conMod: 1,
      raging: false,
      whispersPick: "History",
      recordedSpells: ["Hex"],
      traits: [],
      species: "human",
      speciesOption: null,
      lightningArmor: false,
    });
    expect(rogue.find((group) => group.id === "action")?.items[0]?.badge).toBe("Sneak Attack 2d6");
    expect(rogue.find((group) => group.id === "bonus")?.items.map((item) => item.name)).toEqual(expect.arrayContaining(["Cunning Action", "Hex"]));
    expect(rogue.find((group) => group.id === "free")?.items.map((item) => item.name)).toEqual(
      expect.arrayContaining(["Wails from the Grave", "Whispers of the Dead"]),
    );

    const ragingVessel = buildQuickActions({
      classId: "barbarian",
      subclassId: "lightning_vessel",
      level: 3,
      proficiency: 2,
      dexMod: 2,
      wisMod: 0,
      conMod: 2,
      raging: true,
      whispersPick: null,
      recordedSpells: null,
      traits: ["Armor of Lightning Resistance"],
      species: "goliath",
      speciesOption: "storm",
      lightningArmor: true,
    });
    expect(ragingVessel.find((group) => group.id === "bonus")?.items.map((item) => item.name)).toEqual(
      expect.arrayContaining(["Rage (active)", "Electrified Chains", "Fulgurant Strike", "Lightning Step"]),
    );
    expect(ragingVessel.find((group) => group.id === "reaction")?.items.map((item) => item.name)).toContain("Storm's Thunder");
    expect(ragingVessel.find((group) => group.id === "free")?.items[0]?.text).toMatch(/2d6/);

    const fighter = buildQuickActions({
      classId: "fighter",
      subclassId: "champion",
      level: 3,
      proficiency: 2,
      dexMod: 1,
      wisMod: 1,
      conMod: 2,
      raging: false,
      whispersPick: null,
      recordedSpells: null,
      traits: ["Blood-Tempered", "Achilles' Heel"],
      species: "human",
      speciesOption: null,
      lightningArmor: false,
    });
    expect(fighter.find((group) => group.id === "action")?.items[0]?.badge).toBe("Crit 19-20");
    expect(fighter.find((group) => group.id === "reaction")?.items.map((item) => item.name)).toContain("Blood-Tempered");
    expect(fighter.find((group) => group.id === "free")?.items.find((item) => item.id === "achilles_heel")?.text).toBe(
      "Achilles' Heel. Part of your vampire blood. What it is stays hidden until you discover it.",
    );
  });
});

describe("resource counters", () => {
  it("tracks Focus, Rage, Wails, and Blood-Tempered", () => {
    const monk = featureCounters("monk", 3, {}, { proficiency: 2, dexMod: 3, species: "orc" });
    expect(monk.find((row) => row.id === "focus_points")).toMatchObject({ max: 3, remaining: 3, recharge: "short" });
    expect(monk.find((row) => row.id === "uncanny_metabolism")).toMatchObject({ max: 1, recharge: "long" });
    expect(monk.find((row) => row.id === "adrenaline_rush")?.max).toBe(2);

    const spent = spendUse({}, monk, "focus_points");
    expect(spent?.focus_points).toBe(2);

    const rage = featureCounters("barbarian", 3, { rage: 1 }, { proficiency: 2, dexMod: 1, species: "goliath", speciesOption: "storm" });
    expect(rageUses(1)).toBe(2);
    expect(rageUses(3)).toBe(3);
    expect(rage.find((row) => row.id === "rage")).toMatchObject({ max: 3, remaining: 1, shortGain: 1 });
    expect(rage.find((row) => row.id === "storms_thunder")?.max).toBe(2);
    const afterShort = rechargeCounters(rage, { rage: 1, raging: 1 }, "short");
    expect(afterShort.rage).toBe(2);
    expect(afterShort.raging).toBe(0);
    expect(rechargeCounters(rage, { rage: 0 }, "long").rage).toBe(3);

    expect(wailsUses(3)).toBe(3);
    expect(wailsUses(-1)).toBe(1);
    const phantom = featureCounters("rogue", 3, {}, { subclassId: "phantom", proficiency: 2, dexMod: 3, feats: ["Lucky"] });
    expect(phantom.find((row) => row.id === "wails_from_the_grave")?.max).toBe(3);
    expect(phantom.find((row) => row.id === "luck_points")?.max).toBe(2);

    const fighter = featureCounters("fighter", 3, {}, { proficiency: 2, dexMod: 1, traits: ["Blood-Tempered"] });
    expect(fighter.find((row) => row.id === "second_wind")?.max).toBe(2);
    expect(fighter.find((row) => row.id === "blood_tempered")).toMatchObject({ max: 1, recharge: "short" });
  });
});

describe("attack matching and crits", () => {
  it("matches Crossbow, Light and Flurry of Blows, and marks Champion crits", () => {
    expect(weaponFromName("Crossbow, Light")?.id).toBe("light_crossbow");
    expect(weaponFromName("light crossbow")?.id).toBe("light_crossbow");
    const rogue = buildCombatSheet(
      input({
        className: "Rogue",
        level: 3,
        scores: SCORES,
        recordedAttacks: ["Crossbow, Light"],
      }),
    );
    expect(rogue.attacks[0]?.weaponId).toBe("light_crossbow");
    expect(rogue.attacks[0]?.damage).not.toBe("See your DM");

    const monk = buildCombatSheet(
      input({
        className: "Monk",
        subclassName: "Warrior of Mystic Brews",
        level: 3,
        scores: SCORES,
        recordedAttacks: ["Flurry of Blows"],
      }),
    );
    expect(monk.attacks[0]?.weaponId).toBe("unarmed");
    expect(monk.attacks[0]?.damage).toMatch(/1d6/);
    expect(monk.attacks[0]?.note).toMatch(/Focus Point/);

    const champion = buildCombatSheet(
      input({
        className: "Fighter",
        subclassName: "Champion",
        level: 3,
        scores: SCORES,
        recordedAttacks: ["Longsword"],
      }),
    );
    expect(champion.attacks[0]?.critMin).toBe(19);
    expect(champion.attacks[0]?.note).toMatch(/19 or 20/);
  });
});

describe("hidden trait wording", () => {
  it("keeps DM-only weakness terms out of the repo", () => {
    const forbidden = [
      ["haw", "thorn"].join(""),
      ["heart", "wood"].join(""),
      ["dark", " blood"].join(""),
      ["cold", " blood"].join(""),
    ];
    const hits: string[] = [];
    for (const file of filesIn(".")) {
      if (!/\.(ts|tsx|js|css|json|md|sql)$/.test(file)) continue;
      if (file.includes(`${path.sep}node_modules${path.sep}`) || file.includes(`${path.sep}.next${path.sep}`)) continue;
      const text = readFileSync(file, "utf8").toLowerCase();
      for (const needle of forbidden) {
        if (text.includes(needle)) hits.push(path.relative(ROOT, file));
      }
    }
    expect(hits).toEqual([]);
  });
});
