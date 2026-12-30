/**
 * Local table-sheet fixtures. Not roster players and not company canon.
 * The character page opens these only on localhost when dev login is on.
 */

import { EMPTY_PLAY, type PlayState } from "@/lib/rules/play-state";
import type { CombatInput } from "@/lib/rules/sheet-math";
import type { PoolBalances } from "@/lib/rules/pools";
import type { AbilityScores } from "@/lib/rules/starting-array";

export type SheetPreviewFixture = {
  name: string;
  classLabel: string;
  level: number;
  scores: AbilityScores;
  hp: number;
  skillIds: string[];
  combat: CombatInput;
  features: string;
  progress: string;
  growthPools?: PoolBalances;
};

function play(partial: Partial<PlayState>): PlayState {
  return { ...EMPTY_PLAY, ...partial };
}

const FIGHTER_SCORES: AbilityScores = {
  strength: 16,
  dexterity: 14,
  constitution: 15,
  intelligence: 10,
  wisdom: 12,
  charisma: 8,
};

const DRUID_SCORES: AbilityScores = {
  strength: 10,
  dexterity: 14,
  constitution: 14,
  intelligence: 12,
  wisdom: 16,
  charisma: 8,
};

export const SHEET_PREVIEW_FIXTURES: SheetPreviewFixture[] = [
  {
    name: "Rook Ashvale",
    classLabel: "Human · Fighter",
    level: 3,
    scores: FIGHTER_SCORES,
    hp: 28,
    skillIds: ["athletics", "perception", "intimidation"],
    combat: {
      rank: "Recruit",
      className: "Fighter",
      subclassName: "Champion",
      level: 3,
      inducted: true,
      scores: FIGHTER_SCORES,
      species: "human",
      speciesOption: null,
      originFeat: "Alert",
      humanFeat: "Savage Attacker",
      featNames: ["Alert", "Savage Attacker"],
      backgroundId: "soldier",
      toolId: "dice",
      grantedLanguages: null,
      grantedWeapons: null,
      skillIds: ["athletics", "perception", "intimidation"],
      recordedAttacks: null,
      recordedSpells: null,
      recordedFeatures: null,
      recordedAc: null,
      recordedSpeed: null,
      initiativeExtra: 0,
      initiativeNote: null,
      backgroundBonus: null,
      play: play({
        armorId: "chain_mail",
        shield: false,
        weaponIds: ["greatsword", "flail", "javelin", "unarmed"],
        masteryIds: ["greatsword", "flail", "javelin"],
        fightingStyle: "Defense",
        fighterKit: "a",
        soldierKit: "a",
        kitGoldGranted: true,
        classSkills: ["athletics", "perception"],
        originLanguages: ["elvish", "dwarvish"],
        gear: ["Chain mail", "Greatsword", "Flail", "8 javelins", "Dungeoneer's pack", "Potion vial"],
        gp: 14,
        sp: 6,
        cp: 3,
        attuned: ["Company signet"],
        currentHp: 22,
        tempHp: 4,
      }),
    },
    features: "Soldier background. Local table fixture, not a company character.",
    progress: "Growth stays on this tab. This fixture does not spend Growth.",
    growthPools: { physical: 1, constitution: 0, mental: 0, social: 0, free: 1 },
  },
  {
    name: "Sera Moss",
    classLabel: "Elf · Druid",
    level: 3,
    scores: DRUID_SCORES,
    hp: 24,
    skillIds: ["nature", "perception", "survival", "insight"],
    combat: {
      rank: "Recruit",
      className: "Druid",
      subclassName: "Circle of the Land",
      level: 3,
      inducted: true,
      scores: DRUID_SCORES,
      species: "elf",
      speciesOption: "wood",
      originFeat: null,
      humanFeat: null,
      featNames: ["Lucky"],
      backgroundId: "hermit",
      toolId: "herbalism",
      grantedLanguages: null,
      grantedWeapons: null,
      skillIds: ["nature", "perception", "survival", "insight"],
      recordedAttacks: null,
      recordedSpells: null,
      recordedFeatures: null,
      recordedAc: null,
      recordedSpeed: null,
      initiativeExtra: 0,
      initiativeNote: null,
      backgroundBonus: null,
      play: play({
        armorId: "leather",
        shield: true,
        weaponIds: ["quarterstaff", "scimitar", "unarmed"],
        primalOrder: "warden",
        preparedSpells: ["Cure Wounds", "Thunderwave", "Faerie Fire", "Moonbeam"],
        knownCantrips: ["Druidcraft", "Shillelagh"],
        originLanguages: ["elvish", "gnomish"],
        gear: ["Leather armor", "Shield", "Quarterstaff", "Herbalism kit", "Healer pouch"],
        gp: 9,
        sp: 2,
        currentHp: 18,
      }),
    },
    features: "Hermit background. Local table fixture, not a company character.",
    progress: "Growth stays on this tab. This fixture does not spend Growth.",
  },
];

export function sheetPreviewFixture(name: string | null | undefined): SheetPreviewFixture | null {
  const key = (name ?? "").trim().toLowerCase();
  if (!key) return null;
  return SHEET_PREVIEW_FIXTURES.find((row) => row.name.toLowerCase() === key) ?? null;
}
