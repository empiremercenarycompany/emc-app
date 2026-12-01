import { pendingDisplayName } from "@/lib/rules/pending-names";
import type { AbilityName, AbilityScores } from "./starting-array";
import { BASE_SCORES } from "./starting-array";

/** 2024 backgrounds that do not grant Magic Initiate. Names and mechanics only. */
export type ToolChoice = "artisan" | "gaming" | "instrument" | "listed";

export type RecruitBackground = {
  id: string;
  /** Fallback when no display name is set. The player sees backgroundLabel. */
  name: string;
  abilities: [AbilityName, AbilityName, AbilityName];
  skills: [string, string];
  /** One id is fixed. More than one is the only picker. */
  tools: string[];
  toolChoice: ToolChoice | null;
  /** Shown above a tool picker. Falls back to the choice kind. */
  toolPrompt?: string;
  feat: string;
};

/** Musical instruments a background or a grew-up choice can grant. One list. */
export const MUSICAL_INSTRUMENTS = [
  ["bagpipes", "Bagpipes"],
  ["drum", "Drum"],
  ["dulcimer", "Dulcimer"],
  ["flute", "Flute"],
  ["horn", "Horn"],
  ["lute", "Lute"],
  ["lyre", "Lyre"],
  ["pan_flute", "Pan flute"],
  ["shawm", "Shawm"],
  ["viol", "Viol"],
] as const;

export const ARTISAN_TOOLS = [
  "alchemist",
  "brewer",
  "calligrapher",
  "carpenter",
  "cartographer",
  "cobbler",
  "cook",
  "glassblower",
  "jeweler",
  "leatherworker",
  "mason",
  "painter",
  "potter",
  "smith",
  "tinker",
  "weaver",
  "woodcarver",
] as const;

export const GAMING_SETS = ["dice", "dragonchess", "cards", "three_dragon_ante"] as const;

export const TOOL_LABELS: Record<string, string> = {
  alchemist: "Alchemist's supplies",
  brewer: "Brewer's supplies",
  calligrapher: "Calligrapher's supplies",
  carpenter: "Carpenter's tools",
  cartographer: "Cartographer's tools",
  cobbler: "Cobbler's tools",
  cook: "Cook's utensils",
  glassblower: "Glassblower's tools",
  jeweler: "Jeweler's tools",
  leatherworker: "Leatherworker's tools",
  mason: "Mason's tools",
  painter: "Painter's supplies",
  potter: "Potter's tools",
  smith: "Smith's tools",
  tinker: "Tinker's tools",
  weaver: "Weaver's tools",
  woodcarver: "Woodcarver's tools",
  forgery: "Forgery kit",
  herbalism: "Herbalism kit",
  navigator: "Navigator's tools",
  thieves: "Thieves' tools",
  dice: "Dice set",
  dragonchess: "Dragonchess set",
  cards: "Playing card set",
  three_dragon_ante: "Three-Dragon Ante set",
  bagpipes: "Bagpipes",
  drum: "Drum",
  dulcimer: "Dulcimer",
  flute: "Flute",
  horn: "Horn",
  lute: "Lute",
  lyre: "Lyre",
  pan_flute: "Pan flute",
  shawm: "Shawm",
  viol: "Viol",
};

const INSTRUMENT_IDS = MUSICAL_INSTRUMENTS.map(([id]) => id);

/** Acolyte, Guide, and Sage grant Magic Initiate and are not offered. */
export const EXCLUDED_BACKGROUND_IDS = ["acolyte", "guide", "sage"] as const;

export const BACKGROUNDS: RecruitBackground[] = [
  { id: "soldier", name: "Soldier", abilities: ["strength", "dexterity", "constitution"], skills: ["athletics", "intimidation"], tools: [...GAMING_SETS], toolChoice: "gaming", feat: "Savage Attacker" },
  { id: "criminal", name: "Criminal", abilities: ["dexterity", "constitution", "intelligence"], skills: ["sleight_of_hand", "stealth"], tools: ["thieves"], toolChoice: null, feat: "Alert" },
  { id: "guard", name: "Gate Warden", abilities: ["strength", "intelligence", "wisdom"], skills: ["athletics", "perception"], tools: [...GAMING_SETS], toolChoice: "gaming", feat: "Alert" },
  { id: "farmer", name: "Walled-Farm Hand", abilities: ["strength", "constitution", "wisdom"], skills: ["animal_handling", "nature"], tools: ["carpenter"], toolChoice: null, feat: "Tough" },
  { id: "sailor", name: "Harbour Hand", abilities: ["strength", "dexterity", "wisdom"], skills: ["acrobatics", "perception"], tools: ["navigator"], toolChoice: null, feat: "Brawler" },
  { id: "merchant", name: "Market Trader", abilities: ["constitution", "intelligence", "charisma"], skills: ["animal_handling", "persuasion"], tools: ["navigator"], toolChoice: null, feat: "Lucky" },
  { id: "artisan", name: "Mender", abilities: ["strength", "dexterity", "intelligence"], skills: ["investigation", "persuasion"], tools: [...ARTISAN_TOOLS], toolChoice: "artisan", feat: "Crafter" },
  { id: "scribe", name: "Tally Clerk", abilities: ["dexterity", "intelligence", "wisdom"], skills: ["investigation", "perception"], tools: ["calligrapher"], toolChoice: null, feat: "Skilled" },
  { id: "hermit", name: "Bonesetter", abilities: ["constitution", "wisdom", "charisma"], skills: ["medicine", "religion"], tools: ["herbalism"], toolChoice: null, feat: "Healer" },
  { id: "wayfarer", name: "Ruin Picker", abilities: ["dexterity", "wisdom", "charisma"], skills: ["insight", "stealth"], tools: ["thieves"], toolChoice: null, feat: "Lucky" },
  { id: "charlatan", name: "Charlatan", abilities: ["dexterity", "constitution", "charisma"], skills: ["deception", "sleight_of_hand"], tools: ["forgery"], toolChoice: null, feat: "Skilled" },
  {
    id: "noble",
    name: "House Servant",
    abilities: ["intelligence", "wisdom", "charisma"],
    skills: ["insight", "persuasion"],
    tools: [...GAMING_SETS, "cook", "calligrapher"],
    toolChoice: "listed",
    toolPrompt: "Gaming set, cook's utensils, or calligrapher's supplies",
    feat: "Skilled",
  },
  {
    id: "laborer",
    name: "Hauler",
    abilities: ["strength", "constitution", "wisdom"],
    skills: ["athletics", "survival"],
    tools: ["mason", "carpenter"],
    toolChoice: "listed",
    toolPrompt: "Mason's or carpenter's tools",
    feat: "Tough",
  },
  { id: "hunter", name: "Hinterland Tracker", abilities: ["dexterity", "constitution", "wisdom"], skills: ["survival", "perception"], tools: ["leatherworker"], toolChoice: null, feat: "Alert" },
  { id: "tinker", name: "Salvage Mender", abilities: ["dexterity", "intelligence", "wisdom"], skills: ["arcana", "investigation"], tools: ["tinker"], toolChoice: null, feat: "Crafter" },
  {
    id: "entertainer",
    name: "Tavern Player",
    abilities: ["strength", "dexterity", "charisma"],
    skills: ["acrobatics", "performance"],
    tools: [...INSTRUMENT_IDS],
    toolChoice: "instrument",
    toolPrompt: "Musical instrument",
    feat: "Musician",
  },
];

export const BACKGROUND_BLURB: Record<string, string> = {
  soldier: "You've drilled, marched and fought before.",
  criminal: "You've lived by nerve and quiet hands.",
  guard: "You've walked the wall and watched a gate.",
  farmer: "You've worked fields, flocks and garden boxes.",
  sailor: "You've hauled nets and lines on the harbour.",
  merchant: "You've bought, sold and haggled in the Market Ward.",
  artisan: "You've made and fixed things with your hands.",
  scribe: "You've kept records and caught what others missed.",
  hermit: "You've mended people.",
  wayfarer: "You grew up picking through what others left.",
  charlatan: "You traded or made things, and gave a little less than you charged for.",
  noble: "You served in a noble house: doors, tables, errands and secrets.",
  laborer: "You've hauled timber, stone and cargo for a living.",
  hunter: "You've tracked game past the walls and come home.",
  tinker: "You've pulled old machines apart to see how they work.",
  entertainer: "You've kept a crowd happy for coin.",
};

export const FEAT_BLURB: Record<string, string> = {
  Alert: "First to react when trouble starts.",
  Skilled: "Picked up three extra knacks.",
  "Savage Attacker": "Hits that land hard.",
  Crafter: "Makes and mends gear fast and cheap.",
  Tough: "Takes more punishment.",
  Healer: "Patches people up.",
  Lucky: "Fortune leans your way.",
  Brawler: "Fights with fists and whatever's at hand.",
  "Tavern Brawler": "Fights with fists and whatever's at hand.",
  Musician: "Lifts spirits with a song.",
};

export function backgroundById(id: string): RecruitBackground | undefined {
  return BACKGROUNDS.find((row) => row.id === id);
}

/** Player-facing background name. A lore rename lives in pending-names.ts. */
export function backgroundLabel(id: string | null | undefined, storedName?: string | null): string {
  if (!id && !storedName) return "";
  return (id ? pendingDisplayName("background", id) : null) ?? storedName ?? id ?? "";
}

/** Player-facing feat name. The stored id stays Crafter, Tough, and the rest. */
export function featLabel(feat: string | null | undefined): string {
  if (!feat) return "";
  return pendingDisplayName("feat", feat) ?? feat;
}

/** A missing preview is a dash. It never pretends the array is all 8s. */
export function shownScore(scores: AbilityScores | null, ability: AbilityName): string {
  if (!scores) return "—";
  return String(scores[ability]);
}

export function papersMissing(input: {
  name: string;
  species: string;
  backgroundId: string;
  scores: AbilityScores | null;
}): string[] {
  const missing: string[] = [];
  if (!input.name.trim()) missing.push("Add your name.");
  if (!input.species) missing.push("Choose your people.");
  if (!input.backgroundId || !backgroundById(input.backgroundId)) missing.push("Choose your past.");
  if (!input.scores) missing.push("Pick two different abilities.");
  return missing;
}

export function toolChoiceLabel(choice: ToolChoice): string {
  if (choice === "artisan") return "Artisan's tools";
  if (choice === "gaming") return "Gaming set";
  if (choice === "instrument") return "Musical instrument";
  return "Tool";
}

export function backgroundToolPrompt(background: RecruitBackground): string {
  return background.toolPrompt ?? (background.toolChoice ? toolChoiceLabel(background.toolChoice) : "Tool");
}

export function recruitScores(
  mode: "plus1" | "plus2",
  abilities: [AbilityName, AbilityName, AbilityName],
  plus2?: AbilityName,
  plus1?: AbilityName,
): AbilityScores | null {
  const scores = { ...BASE_SCORES };
  if (mode === "plus1") {
    for (const ability of abilities) scores[ability] = 9;
    return scores;
  }
  if (!plus2 || !plus1 || plus2 === plus1) return null;
  if (!abilities.includes(plus2) || !abilities.includes(plus1)) return null;
  scores[plus2] = 10;
  scores[plus1] = 9;
  return scores;
}
