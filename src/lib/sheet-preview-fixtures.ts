/**
 * Local table-sheet fixtures. Not roster players and not company canon.
 * The character page opens these only on localhost when dev login is on.
 */

import { EMPTY_PLAY, type PlayState } from "@/lib/rules/play-state";
import type { SheetInventory } from "@/lib/inventory-load";
import { DEFAULT_INVENTORY_SETTINGS, type SheetItem } from "@/lib/rules/inventory";
import { LOCKED_DOWNTIME_TIERS } from "@/lib/rules/downtime";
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
  inventory: SheetInventory;
};

function item(partial: Partial<SheetItem> & Pick<SheetItem, "id" | "name">): SheetItem {
  return {
    quantity: 1,
    equipped: false,
    attuned: false,
    containerId: null,
    status: "held",
    source: "srd-5.2",
    kind: "mundane",
    weight: 1,
    requiresAttunement: false,
    container: false,
    armorId: null,
    weaponId: null,
    shield: false,
    ...partial,
  };
}

function previewInventory(play: PlayState, items: SheetItem[], downtime: Partial<SheetInventory> = {}): SheetInventory {
  return {
    settings: DEFAULT_INVENTORY_SETTINGS,
    coins: { cp: play.cp, sp: play.sp, ep: play.ep, gp: play.gp, pp: play.pp },
    items,
    catalog: [
      { id: "torch", name: "Torch" },
      { id: "rope", name: "Rope" },
    ],
    notes: play.gear,
    requests: [],
    holdings: {
      squadName: "Table squad",
      squadPurse: { cp: 0, sp: 0, ep: 0, gp: 12, pp: 0 },
      companyPurse: { cp: 0, sp: 0, ep: 0, gp: 30, pp: 0 },
      squadItems: [{ name: "Rope", quantity: 1 }],
      companyItems: [{ name: "Backpack", quantity: 2 }],
    },
    downtime: 4,
    downtimeReserved: 2,
    goals: [{ id: "goal-1", title: "Longsword training", successes: 2, required: 6, status: "open" }],
    downtimeRequests: [{ id: "down-1", goalId: "goal-1", stake: 2, status: "pending", roll: null, succeeded: null }],
    tiers: LOCKED_DOWNTIME_TIERS,
    goalAwardsThisWeek: 0,
    ...downtime,
  };
}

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
        customAttacks: [{ name: "Thrown dagger", toHit: 4, damage: "1d4+2", range: "20/60 ft" }],
      }),
    },
    features: "Soldier background. Athletics and Intimidation. Local table fixture, not a company character.",
    progress: "Growth stays on this tab. This fixture does not spend Growth.",
    growthPools: { physical: 1, constitution: 0, mental: 0, social: 0, free: 1 },
    inventory: previewInventory(
      play({
        gear: ["Chain mail", "Greatsword", "Flail", "8 javelins", "Dungeoneer's pack", "Potion vial"],
        gp: 14,
        sp: 6,
        cp: 3,
      }),
      [
        item({ id: "pack", name: "Backpack", container: true, weight: 5 }),
        item({ id: "mail", name: "Chain mail", equipped: true, weight: 55, armorId: "chain_mail" }),
        item({ id: "sword", name: "Greatsword", equipped: true, weight: 6, weaponId: "greatsword", containerId: "pack" }),
        item({ id: "flail", name: "Flail", weight: 2, weaponId: "flail" }),
        item({ id: "potion", name: "Potion of healing", kind: "consumable", weight: 0.5 }),
        item({
          id: "signet",
          name: "Company signet",
          source: "homebrew",
          kind: "magic",
          weight: 0,
          requiresAttunement: true,
          attuned: true,
        }),
      ],
    ),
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
    inventory: previewInventory(
      play({
        gear: ["Leather armor", "Shield", "Quarterstaff", "Herbalism kit", "Healer pouch"],
        gp: 9,
        sp: 2,
      }),
      [
        item({ id: "leather", name: "Leather armor", equipped: true, weight: 10, armorId: "leather" }),
        item({ id: "shield", name: "Shield", equipped: true, weight: 6, shield: true }),
        item({ id: "staff", name: "Quarterstaff", equipped: true, weight: 4, weaponId: "quarterstaff" }),
      ],
      { downtime: 2, downtimeReserved: 0, goals: [], downtimeRequests: [] },
    ),
  },
];

export function sheetPreviewFixture(name: string | null | undefined): SheetPreviewFixture | null {
  const key = (name ?? "").trim().toLowerCase();
  if (!key) return null;
  return SHEET_PREVIEW_FIXTURES.find((row) => row.name.toLowerCase() === key) ?? null;
}
