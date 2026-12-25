/**
 * Weapon cards for the sheet. SRD 5.2 (2024 rules).
 * Wording is the Company's short form, not the source text.
 * System Reference Document 5.2 by Wizards of the Coast LLC, CC BY 4.0.
 */

export type WeaponMastery = "cleave" | "graze" | "nick" | "push" | "sap" | "slow" | "topple" | "vex";

export type WeaponCategory = "simple" | "martial" | "unarmed" | "improvised";

export type WeaponDef = {
  id: string;
  name: string;
  category: WeaponCategory;
  /** Damage dice before the modifier. "1" is a flat 1, used for an unarmed strike. */
  dice: string;
  type: string;
  mastery: WeaponMastery | null;
  finesse: boolean;
  light: boolean;
  thrown: boolean;
  ranged: boolean;
  versatile: string | null;
  heavy: boolean;
  twoHanded: boolean;
  aliases: string[];
};

export const MASTERY_TEXT: Record<WeaponMastery, { name: string; text: string }> = {
  cleave: {
    name: "Cleave",
    text: "Once a turn, if you hit a creature, you can make a melee attack with this weapon against a second creature within 5 feet. That extra hit does not add your ability modifier unless it is negative.",
  },
  graze: {
    name: "Graze",
    text: "If the attack misses, the target still takes damage equal to the ability modifier you used. A negative modifier deals none.",
  },
  nick: {
    name: "Nick",
    text: "When you use the Light property's extra attack, you can make it as part of the Attack action instead of a bonus action. Once a turn.",
  },
  push: {
    name: "Push",
    text: "On a hit, you can push a Large or smaller target up to 10 feet straight away from you.",
  },
  sap: {
    name: "Sap",
    text: "On a hit, the target has disadvantage on its next attack roll before the start of your next turn.",
  },
  slow: {
    name: "Slow",
    text: "On a hit, the target's Speed drops by 10 feet until the start of your next turn.",
  },
  topple: {
    name: "Topple",
    text: "On a hit, the target makes a Constitution save or falls prone. The DC is 8 plus the ability modifier you used plus your proficiency bonus.",
  },
  vex: {
    name: "Vex",
    text: "On a hit, you have advantage on your next attack roll against that target before the end of your next turn.",
  },
};

function weapon(row: WeaponDef): WeaponDef {
  return row;
}

export const WEAPONS: WeaponDef[] = [
  weapon({ id: "club", name: "Club", category: "simple", dice: "1d4", type: "bludgeoning", mastery: "slow", finesse: false, light: true, thrown: false, ranged: false, versatile: null, heavy: false, twoHanded: false, aliases: ["club"] }),
  weapon({ id: "dagger", name: "Dagger", category: "simple", dice: "1d4", type: "piercing", mastery: "nick", finesse: true, light: true, thrown: true, ranged: false, versatile: null, heavy: false, twoHanded: false, aliases: ["dagger"] }),
  weapon({ id: "greatclub", name: "Greatclub", category: "simple", dice: "1d8", type: "bludgeoning", mastery: "push", finesse: false, light: false, thrown: false, ranged: false, versatile: null, heavy: false, twoHanded: true, aliases: ["greatclub"] }),
  weapon({ id: "handaxe", name: "Handaxe", category: "simple", dice: "1d6", type: "slashing", mastery: "vex", finesse: false, light: true, thrown: true, ranged: false, versatile: null, heavy: false, twoHanded: false, aliases: ["handaxe", "hand axe"] }),
  weapon({ id: "javelin", name: "Javelin", category: "simple", dice: "1d6", type: "piercing", mastery: "slow", finesse: false, light: false, thrown: true, ranged: false, versatile: null, heavy: false, twoHanded: false, aliases: ["javelin"] }),
  weapon({ id: "light_hammer", name: "Light hammer", category: "simple", dice: "1d4", type: "bludgeoning", mastery: "nick", finesse: false, light: true, thrown: true, ranged: false, versatile: null, heavy: false, twoHanded: false, aliases: ["light hammer"] }),
  weapon({ id: "mace", name: "Mace", category: "simple", dice: "1d6", type: "bludgeoning", mastery: "sap", finesse: false, light: false, thrown: false, ranged: false, versatile: null, heavy: false, twoHanded: false, aliases: ["mace"] }),
  weapon({ id: "quarterstaff", name: "Quarterstaff", category: "simple", dice: "1d6", type: "bludgeoning", mastery: "topple", finesse: false, light: false, thrown: false, ranged: false, versatile: "1d8", heavy: false, twoHanded: false, aliases: ["quarterstaff", "staff"] }),
  weapon({ id: "sickle", name: "Sickle", category: "simple", dice: "1d4", type: "slashing", mastery: "nick", finesse: false, light: true, thrown: false, ranged: false, versatile: null, heavy: false, twoHanded: false, aliases: ["sickle"] }),
  weapon({ id: "spear", name: "Spear", category: "simple", dice: "1d6", type: "piercing", mastery: "sap", finesse: false, light: false, thrown: true, ranged: false, versatile: "1d8", heavy: false, twoHanded: false, aliases: ["spear"] }),
  weapon({ id: "dart", name: "Dart", category: "simple", dice: "1d4", type: "piercing", mastery: "vex", finesse: true, light: false, thrown: true, ranged: true, versatile: null, heavy: false, twoHanded: false, aliases: ["dart"] }),
  weapon({ id: "light_crossbow", name: "Light crossbow", category: "simple", dice: "1d8", type: "piercing", mastery: "slow", finesse: false, light: false, thrown: false, ranged: true, versatile: null, heavy: false, twoHanded: true, aliases: ["light crossbow"] }),
  weapon({ id: "shortbow", name: "Shortbow", category: "simple", dice: "1d6", type: "piercing", mastery: "vex", finesse: false, light: false, thrown: false, ranged: true, versatile: null, heavy: false, twoHanded: true, aliases: ["shortbow", "short bow"] }),
  weapon({ id: "sling", name: "Sling", category: "simple", dice: "1d4", type: "bludgeoning", mastery: "slow", finesse: false, light: false, thrown: false, ranged: true, versatile: null, heavy: false, twoHanded: false, aliases: ["sling"] }),
  weapon({ id: "battleaxe", name: "Battleaxe", category: "martial", dice: "1d8", type: "slashing", mastery: "topple", finesse: false, light: false, thrown: false, ranged: false, versatile: "1d10", heavy: false, twoHanded: false, aliases: ["battleaxe", "battle axe"] }),
  weapon({ id: "flail", name: "Flail", category: "martial", dice: "1d8", type: "bludgeoning", mastery: "sap", finesse: false, light: false, thrown: false, ranged: false, versatile: null, heavy: false, twoHanded: false, aliases: ["flail"] }),
  weapon({ id: "glaive", name: "Glaive", category: "martial", dice: "1d10", type: "slashing", mastery: "graze", finesse: false, light: false, thrown: false, ranged: false, versatile: null, heavy: true, twoHanded: true, aliases: ["glaive"] }),
  weapon({ id: "greataxe", name: "Greataxe", category: "martial", dice: "1d12", type: "slashing", mastery: "cleave", finesse: false, light: false, thrown: false, ranged: false, versatile: null, heavy: true, twoHanded: true, aliases: ["greataxe", "great axe"] }),
  weapon({ id: "greatsword", name: "Greatsword", category: "martial", dice: "2d6", type: "slashing", mastery: "graze", finesse: false, light: false, thrown: false, ranged: false, versatile: null, heavy: true, twoHanded: true, aliases: ["greatsword", "great sword"] }),
  weapon({ id: "halberd", name: "Halberd", category: "martial", dice: "1d10", type: "slashing", mastery: "cleave", finesse: false, light: false, thrown: false, ranged: false, versatile: null, heavy: true, twoHanded: true, aliases: ["halberd"] }),
  weapon({ id: "lance", name: "Lance", category: "martial", dice: "1d10", type: "piercing", mastery: "topple", finesse: false, light: false, thrown: false, ranged: false, versatile: null, heavy: true, twoHanded: true, aliases: ["lance"] }),
  weapon({ id: "longsword", name: "Longsword", category: "martial", dice: "1d8", type: "slashing", mastery: "sap", finesse: false, light: false, thrown: false, ranged: false, versatile: "1d10", heavy: false, twoHanded: false, aliases: ["longsword", "long sword"] }),
  weapon({ id: "maul", name: "Maul", category: "martial", dice: "2d6", type: "bludgeoning", mastery: "topple", finesse: false, light: false, thrown: false, ranged: false, versatile: null, heavy: true, twoHanded: true, aliases: ["maul"] }),
  weapon({ id: "morningstar", name: "Morningstar", category: "martial", dice: "1d8", type: "piercing", mastery: "sap", finesse: false, light: false, thrown: false, ranged: false, versatile: null, heavy: false, twoHanded: false, aliases: ["morningstar", "morning star"] }),
  weapon({ id: "pike", name: "Pike", category: "martial", dice: "1d10", type: "piercing", mastery: "push", finesse: false, light: false, thrown: false, ranged: false, versatile: null, heavy: true, twoHanded: true, aliases: ["pike"] }),
  weapon({ id: "rapier", name: "Rapier", category: "martial", dice: "1d8", type: "piercing", mastery: "vex", finesse: true, light: false, thrown: false, ranged: false, versatile: null, heavy: false, twoHanded: false, aliases: ["rapier"] }),
  weapon({ id: "scimitar", name: "Scimitar", category: "martial", dice: "1d6", type: "slashing", mastery: "nick", finesse: true, light: true, thrown: false, ranged: false, versatile: null, heavy: false, twoHanded: false, aliases: ["scimitar"] }),
  weapon({ id: "shortsword", name: "Shortsword", category: "martial", dice: "1d6", type: "piercing", mastery: "vex", finesse: true, light: true, thrown: false, ranged: false, versatile: null, heavy: false, twoHanded: false, aliases: ["shortsword", "short sword"] }),
  weapon({ id: "trident", name: "Trident", category: "martial", dice: "1d8", type: "piercing", mastery: "topple", finesse: false, light: false, thrown: true, ranged: false, versatile: "1d10", heavy: false, twoHanded: false, aliases: ["trident"] }),
  weapon({ id: "warhammer", name: "Warhammer", category: "martial", dice: "1d8", type: "bludgeoning", mastery: "push", finesse: false, light: false, thrown: false, ranged: false, versatile: "1d10", heavy: false, twoHanded: false, aliases: ["warhammer", "war hammer"] }),
  weapon({ id: "war_pick", name: "War pick", category: "martial", dice: "1d8", type: "piercing", mastery: "sap", finesse: false, light: false, thrown: false, ranged: false, versatile: "1d10", heavy: false, twoHanded: false, aliases: ["war pick", "warpick"] }),
  weapon({ id: "whip", name: "Whip", category: "martial", dice: "1d4", type: "slashing", mastery: "slow", finesse: true, light: false, thrown: false, ranged: false, versatile: null, heavy: false, twoHanded: false, aliases: ["whip"] }),
  weapon({ id: "blowgun", name: "Blowgun", category: "martial", dice: "1", type: "piercing", mastery: "vex", finesse: false, light: false, thrown: false, ranged: true, versatile: null, heavy: false, twoHanded: false, aliases: ["blowgun"] }),
  weapon({ id: "hand_crossbow", name: "Hand crossbow", category: "martial", dice: "1d6", type: "piercing", mastery: "vex", finesse: false, light: true, thrown: false, ranged: true, versatile: null, heavy: false, twoHanded: false, aliases: ["hand crossbow"] }),
  weapon({ id: "heavy_crossbow", name: "Heavy crossbow", category: "martial", dice: "1d10", type: "piercing", mastery: "push", finesse: false, light: false, thrown: false, ranged: true, versatile: null, heavy: true, twoHanded: true, aliases: ["heavy crossbow"] }),
  weapon({ id: "longbow", name: "Longbow", category: "martial", dice: "1d8", type: "piercing", mastery: "slow", finesse: false, light: false, thrown: false, ranged: true, versatile: null, heavy: true, twoHanded: true, aliases: ["longbow", "long bow"] }),
  weapon({ id: "musket", name: "Musket", category: "martial", dice: "1d12", type: "piercing", mastery: "slow", finesse: false, light: false, thrown: false, ranged: true, versatile: null, heavy: false, twoHanded: true, aliases: ["musket"] }),
  weapon({ id: "pistol", name: "Pistol", category: "martial", dice: "1d10", type: "piercing", mastery: "vex", finesse: false, light: false, thrown: false, ranged: true, versatile: null, heavy: false, twoHanded: false, aliases: ["pistol"] }),
  weapon({ id: "unarmed", name: "Unarmed strike", category: "unarmed", dice: "1", type: "bludgeoning", mastery: null, finesse: false, light: false, thrown: false, ranged: false, versatile: null, heavy: false, twoHanded: false, aliases: ["unarmed", "unarmed strike"] }),
  weapon({ id: "improvised", name: "Improvised weapon", category: "improvised", dice: "1d4", type: "bludgeoning", mastery: null, finesse: false, light: false, thrown: false, ranged: false, versatile: null, heavy: false, twoHanded: false, aliases: ["improvised", "improvised weapon"] }),
];

const BY_ID = new Map(WEAPONS.map((row) => [row.id, row]));

export function weaponById(id: string | null | undefined): WeaponDef | null {
  if (!id) return null;
  return BY_ID.get(id) ?? null;
}

function normalizeWeaponName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function weaponTokens(name: string): string {
  return normalizeWeaponName(name).split(" ").filter(Boolean).sort().join(" ");
}

export function weaponFromName(name: string): WeaponDef | null {
  const text = normalizeWeaponName(name);
  if (!text) return null;
  const tokens = weaponTokens(name);
  const exact = WEAPONS.find((row) => {
    const names = [row.name, ...row.aliases];
    return names.some((label) => normalizeWeaponName(label) === text || weaponTokens(label) === tokens);
  });
  if (exact) return exact;
  const sorted = [...WEAPONS].sort((a, b) => b.name.length - a.name.length);
  return (
    sorted.find((row) => {
      const names = [row.name, ...row.aliases].map(normalizeWeaponName);
      return names.some((label) => label.length > 2 && (text.includes(label) || tokens.includes(weaponTokens(label))));
    }) ?? null
  );
}

export function magicBonusFromName(name: string): number {
  const match = /\+\s*(\d+)/.exec(name);
  if (!match) return 0;
  const value = Number(match[1]);
  if (!Number.isInteger(value) || value < 0 || value > 3) return 0;
  return value;
}

const WEAPON_EXTRA: Record<string, { range?: string; ammo?: string; loading?: boolean; reach?: boolean }> = {
  dagger: { range: "20/60" },
  handaxe: { range: "20/60" },
  javelin: { range: "30/120" },
  light_hammer: { range: "20/60" },
  spear: { range: "20/60" },
  dart: { range: "20/60" },
  light_crossbow: { range: "80/320", ammo: "bolt", loading: true },
  shortbow: { range: "80/320", ammo: "arrow" },
  sling: { range: "30/120", ammo: "bullet" },
  glaive: { reach: true },
  halberd: { reach: true },
  lance: { reach: true },
  pike: { reach: true },
  whip: { reach: true },
  trident: { range: "20/60" },
  blowgun: { range: "25/100", ammo: "needle", loading: true },
  hand_crossbow: { range: "30/120", ammo: "bolt", loading: true },
  heavy_crossbow: { range: "100/400", ammo: "bolt", loading: true },
  longbow: { range: "150/600", ammo: "arrow" },
  musket: { range: "40/120", ammo: "bullet", loading: true },
  pistol: { range: "30/90", ammo: "bullet", loading: true },
};

/** SRD 5.2 property line: range, ammunition, loading, two-handed, light, finesse, and the rest. */
export function weaponProperties(weapon: WeaponDef): string {
  const extra = WEAPON_EXTRA[weapon.id] ?? {};
  const parts: string[] = [];
  if (weapon.finesse) parts.push("Finesse");
  if (weapon.light) parts.push("Light");
  if (weapon.heavy) parts.push("Heavy");
  if (extra.reach) parts.push("Reach");
  if (weapon.twoHanded) parts.push(weapon.id === "lance" ? "Two-Handed (unless mounted)" : "Two-Handed");
  if (weapon.versatile) parts.push(`Versatile (${weapon.versatile})`);
  if (weapon.thrown && extra.range) parts.push(`Thrown (range ${extra.range})`);
  if (extra.ammo && extra.range && !weapon.thrown) parts.push(`Ammunition (range ${extra.range}; ${extra.ammo})`);
  if (extra.loading) parts.push("Loading");
  return parts.join(", ");
}
