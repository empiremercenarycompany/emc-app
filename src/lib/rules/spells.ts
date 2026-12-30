/**
 * Spellcasting numbers and a short spell list for the sheet.
 * SRD 5.2 (2024 rules). Wording is the Company's short form.
 * System Reference Document 5.2 by Wizards of the Coast LLC, CC BY 4.0.
 */

import type { AbilityName } from "./starting-array";
import type { CasterKind, ClassDef } from "./classes";

const HALF_SLOTS: number[][] = [
  [2],
  [2],
  [3],
  [3],
  [4, 2],
  [4, 2],
  [4, 3],
  [4, 3],
  [4, 3, 2],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2],
];

const HALF_PREPARED = [2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15];

const FULL_SLOTS: number[][] = [
  [2],
  [3],
  [4, 2],
  [4, 3],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

const DRUID_PREPARED = [4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 18, 18, 19, 19, 20, 21, 22];
const DRUID_CANTRIPS = [2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4];

export type SpellCard = {
  name: string;
  level: number;
  classes: string[];
  text: string;
  always?: string[];
};

export const SPELLS: SpellCard[] = [
  { name: "Druidcraft", level: 0, classes: ["druid"], text: "A tiny nature trick: a breeze, a flower, a weather hint, or a small sensory effect." },
  { name: "Guidance", level: 0, classes: ["druid"], text: "You touch a willing creature. Once before the spell ends it can add 1d4 to one ability check." },
  { name: "Poison Spray", level: 0, classes: ["druid"], text: "A creature you can see within 30 feet makes a Constitution save or takes 1d12 poison damage." },
  { name: "Produce Flame", level: 0, classes: ["druid"], text: "A flame in your hand sheds light. You can hurl it for 1d8 fire damage on a ranged spell attack." },
  { name: "Resistance", level: 0, classes: ["druid"], text: "You touch a willing creature. Once before the spell ends it can add 1d4 to one save." },
  { name: "Shillelagh", level: 0, classes: ["druid"], text: "A club or quarterstaff you hold deals 1d8 plus your spellcasting modifier, and you can use that ability for its attacks." },
  { name: "Spare the Dying", level: 0, classes: ["druid"], text: "You touch a living creature at 0 hit points and it becomes stable." },
  { name: "Starry Wisp", level: 0, classes: ["druid"], text: "A ranged spell attack deals 1d8 radiant damage, and the target sheds dim light and cannot turn invisible until your next turn." },
  { name: "Minor Illusion", level: 0, classes: ["druid"], text: "You create a sound or an image of an object, no larger than a 5-foot cube, that lasts up to a minute." },
  { name: "Absorb Elements", level: 1, classes: ["druid", "ranger"], text: "Reaction when you take acid, cold, fire, lightning, or thunder damage. You have resistance to that instance, and your next melee hit this turn deals an extra 1d6 of that type." },
  { name: "Animal Friendship", level: 1, classes: ["druid", "ranger"], text: "A beast that can hear you makes a Wisdom save or is charmed by you for a day." },
  { name: "Cure Wounds", level: 1, classes: ["bard", "cleric", "druid", "paladin", "ranger"], text: "A creature you touch regains 2d8 plus your spellcasting modifier in hit points." },
  { name: "Detect Poison and Disease", level: 1, classes: ["druid", "paladin", "ranger"], text: "You sense poison, poisonous creatures, and disease within 30 feet." },
  { name: "Entangle", level: 1, classes: ["druid", "ranger"], text: "Weeds fill a 20-foot square. Each creature there makes a Strength save or is restrained." },
  { name: "Faerie Fire", level: 1, classes: ["druid"], text: "Objects and creatures in a 20-foot cube make a Dexterity save or outline in light. Attacks against a marked creature have advantage if the attacker can see it." },
  { name: "Fog Cloud", level: 1, classes: ["druid", "ranger"], text: "A 20-foot-radius sphere of fog is heavily obscured." },
  { name: "Goodberry", level: 1, classes: ["druid", "ranger"], text: "You make 10 berries. A creature can use a bonus action to eat one and regain 1 hit point. The berries lose their power after a day." },
  { name: "Hunter's Mark", level: 1, classes: ["ranger"], always: ["ranger"], text: "You mark a creature you can see. Your weapon hits against it deal an extra 1d6 force damage, and you have advantage on checks to find it. Rangers keep this prepared for free." },
  { name: "Longstrider", level: 1, classes: ["druid", "ranger"], text: "A willing creature's Speed increases by 10 feet for an hour." },
  { name: "Speak with Animals", level: 1, classes: ["druid", "ranger"], text: "You understand and speak with beasts for 10 minutes." },
  { name: "Thunderwave", level: 1, classes: ["druid"], text: "Each creature in a 15-foot cube makes a Constitution save or takes 2d8 thunder damage and is pushed 10 feet." },
  { name: "Tonic of Resolve", level: 1, classes: ["paladin"], text: "Up to three creatures add 1d4 to attack rolls and saves for up to a minute. Concentration." },
  { name: "Command", level: 1, classes: ["paladin"], text: "A creature that can hear you makes a Wisdom save or follows a one-word order on its next turn." },
  { name: "Compelled Duel", level: 1, classes: ["paladin"], text: "A creature makes a Wisdom save or is drawn to fight you. It has disadvantage on attacks against anyone else." },
  { name: "Catalytic Strike", level: 1, classes: ["paladin"], always: ["paladin"], text: "Bonus action, immediately after you hit with a melee weapon or an Unarmed Strike. The target takes an extra 2d8 radiant damage, plus 1d8 if it is a fiend or undead. From paladin level 2 this stays prepared, and once per long rest it costs no slot." },
  { name: "Heroism", level: 1, classes: ["paladin"], text: "A willing creature is immune to frightened and gains temporary hit points equal to your spellcasting modifier at the start of each of its turns. Concentration." },
  { name: "Aegis Ward", level: 1, classes: ["paladin"], text: "A creature you can see gains +2 AC for up to 10 minutes. Concentration." },
  { name: "Searing Smite", level: 1, classes: ["paladin"], text: "The next time you hit with a melee weapon, the target takes an extra 1d6 fire damage and catches fire." },
  { name: "Thunderous Smite", level: 1, classes: ["paladin"], text: "The next time you hit with a melee weapon, the target takes an extra 2d6 thunder damage and, on a failed Strength save, is pushed 10 feet and falls prone." },
  { name: "Wrathful Smite", level: 1, classes: ["paladin"], text: "The next time you hit with a melee weapon, the target takes an extra 1d6 psychic damage and must succeed on a Wisdom save or be frightened of you." },
  { name: "Ensnaring Strike", level: 1, classes: ["ranger"], text: "The next time you hit with a weapon, the target makes a Strength save or is restrained by vines." },
  { name: "Hail of Thorns", level: 1, classes: ["ranger"], text: "The next time you hit with a ranged weapon, thorns burst. The target and each creature within 5 feet of it make a Dexterity save or take 1d10 piercing damage." },
  { name: "Find Familiar", level: 1, classes: ["druid"], text: "You gain a spirit familiar that takes the form of a small beast. It can deliver touch spells and share its senses." },
  { name: "Barkskin", level: 2, classes: ["druid", "ranger"], text: "A willing creature's AC cannot be lower than 17 for up to an hour. Concentration." },
  { name: "Lesser Restoration", level: 2, classes: ["druid", "paladin", "ranger"], text: "You end one disease or one of blinded, deafened, paralyzed, or poisoned on a creature you touch." },
  { name: "Moonbeam", level: 2, classes: ["druid"], text: "A 5-foot-radius beam of moonlight. A creature that enters it or starts its turn there makes a Constitution save or takes 2d10 radiant damage. Concentration." },
  { name: "Pass without Trace", level: 2, classes: ["druid", "ranger"], text: "You and creatures you choose within 30 feet add 10 to Stealth checks and leave no tracks. Concentration." },
  { name: "Spike Growth", level: 2, classes: ["druid", "ranger"], text: "The ground in a 20-foot radius is difficult terrain and deals 2d4 piercing damage for every 5 feet a creature moves through it. Concentration." },
  { name: "Aid", level: 2, classes: ["paladin", "ranger"], text: "Up to three creatures gain 5 current and maximum hit points for 8 hours." },
  { name: "Find Steed", level: 2, classes: ["paladin"], text: "You summon a loyal otherworldly mount. From paladin level 5 this spell stays prepared." },
  { name: "Magic Weapon", level: 2, classes: ["paladin", "ranger"], text: "A nonmagical weapon you touch becomes a +1 magic weapon. Concentration." },
  { name: "Zone of Truth", level: 2, classes: ["paladin", "bard", "cleric"], text: "Creatures in a 15-foot radius make a Charisma save or cannot lie while inside it." },
  { name: "Vicious Mockery", level: 0, classes: ["bard"], text: "A creature you can see within 60 feet makes a Wisdom save or takes 1d6 psychic damage and has disadvantage on its next attack roll." },
  { name: "Sacred Flame", level: 0, classes: ["cleric"], text: "A creature you can see within 60 feet makes a Dexterity save or takes 1d8 radiant damage." },
  { name: "Fire Bolt", level: 0, classes: ["sorcerer", "wizard"], text: "A ranged spell attack deals 1d10 fire damage. A flammable object that is not worn or carried starts burning." },
  { name: "Eldritch Blast", level: 0, classes: ["warlock"], text: "A ranged spell attack deals 1d10 force damage." },
  { name: "Mage Hand", level: 0, classes: ["bard", "sorcerer", "warlock", "wizard"], text: "A spectral hand appears within 30 feet and can manipulate an object." },
  { name: "Healing Word", level: 1, classes: ["bard", "cleric", "druid"], text: "A creature you can see within 60 feet regains 2d4 plus your spellcasting modifier in hit points." },
  { name: "Magic Missile", level: 1, classes: ["sorcerer", "wizard"], text: "Three darts of force hit creatures you can see. Each dart deals 1d4+1 force damage." },
  { name: "Hex", level: 1, classes: ["warlock"], text: "A creature you can see takes an extra 1d6 necrotic damage when you hit it, and has disadvantage on one ability's checks. Concentration." },
  { name: "Shield", level: 1, classes: ["sorcerer", "wizard"], text: "Reaction when you are hit or targeted by Magic Missile. You gain +5 AC until your next turn." },
  { name: "Bless", level: 1, classes: ["cleric", "paladin"], text: "Up to three creatures add 1d4 to attack rolls and saves for up to a minute. Concentration." },
  { name: "Dissonant Whispers", level: 1, classes: ["bard"], text: "A creature you can see makes a Wisdom save or takes 3d6 psychic damage and uses its reaction to move away." },
  { name: "Charm Person", level: 1, classes: ["bard", "sorcerer", "warlock", "wizard"], text: "A humanoid makes a Wisdom save or regards you as a friendly acquaintance for an hour." },
  { name: "Sleep", level: 1, classes: ["bard", "sorcerer", "wizard"], text: "Creatures in a 20-foot radius fall asleep, starting with the lowest current hit points, up to 5d8 hit points." },
  { name: "Guiding Bolt", level: 1, classes: ["cleric"], text: "A ranged spell attack deals 4d6 radiant damage, and the next attack against the target has advantage." },
  { name: "Burning Hands", level: 1, classes: ["sorcerer", "wizard"], text: "Each creature in a 15-foot cone makes a Dexterity save or takes 3d6 fire damage." },
  { name: "Armor of Agathys", level: 1, classes: ["warlock"], text: "You gain 5 temporary hit points. A creature that hits you with a melee attack takes 5 cold damage." },
  { name: "Detect Magic", level: 1, classes: ["bard", "cleric", "druid", "sorcerer", "wizard"], text: "For 10 minutes you sense magic within 30 feet. Concentration." },
];

export type SpellcastingCard = {
  ability: AbilityName;
  abilityLabel: string;
  saveDc: number;
  attack: number;
  cantrips: number;
  prepared: number;
  slots: { level: number; total: number }[];
  spells: { name: string; level: number; text: string; always: boolean }[];
};

const ABILITY_LABEL: Record<AbilityName, string> = {
  strength: "Strength",
  dexterity: "Dexterity",
  constitution: "Constitution",
  intelligence: "Intelligence",
  wisdom: "Wisdom",
  charisma: "Charisma",
};

const PACT_SLOTS: { total: number; level: number }[] = [
  { total: 1, level: 1 },
  { total: 2, level: 1 },
  { total: 2, level: 2 },
  { total: 2, level: 2 },
  { total: 2, level: 3 },
  { total: 2, level: 3 },
  { total: 2, level: 4 },
  { total: 2, level: 4 },
  { total: 2, level: 5 },
  { total: 2, level: 5 },
  { total: 3, level: 5 },
  { total: 3, level: 5 },
  { total: 3, level: 5 },
  { total: 3, level: 5 },
  { total: 3, level: 5 },
  { total: 3, level: 5 },
  { total: 4, level: 5 },
  { total: 4, level: 5 },
  { total: 4, level: 5 },
  { total: 4, level: 5 },
];

const FULL_PREPARED = [4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 18, 19, 21, 22, 23, 24, 25];
const FULL_CANTRIPS: Record<string, number[]> = {
  bard: [2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
  cleric: [3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
  druid: DRUID_CANTRIPS,
  sorcerer: [4, 4, 4, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6],
  warlock: [2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
  wizard: [3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
};

export function spellSlots(kind: CasterKind, level: number): { level: number; total: number }[] {
  const safe = Math.min(20, Math.max(1, level));
  if (kind === "pact") {
    const pact = PACT_SLOTS[safe - 1];
    return pact ? [{ level: pact.level, total: pact.total }] : [];
  }
  const table = kind === "half" ? HALF_SLOTS : FULL_SLOTS;
  const row = table[safe - 1] ?? [];
  return row.map((total, index) => ({ level: index + 1, total })).filter((slot) => slot.total > 0);
}

export function preparedCount(def: ClassDef, level: number): number {
  const index = Math.min(20, Math.max(1, level)) - 1;
  if (def.id === "druid") return DRUID_PREPARED[index] ?? 0;
  if (def.caster === "half") return HALF_PREPARED[index] ?? 0;
  if (def.caster === "full" || def.caster === "pact") return FULL_PREPARED[index] ?? 0;
  return 0;
}

export function cantripCount(def: ClassDef, level: number): number {
  const row = FULL_CANTRIPS[def.id];
  if (!row) return 0;
  return row[Math.min(20, Math.max(1, level)) - 1] ?? 0;
}

export function spellsForClass(classId: string, level: number): SpellCard[] {
  const max = level >= 5 ? 2 : level >= 3 ? 1 : level >= 1 ? 1 : 0;
  const spellLevel = level >= 3 ? 2 : 1;
  const cap = Math.max(spellLevel, max);
  return SPELLS.filter((spell) => spell.classes.includes(classId) && spell.level <= cap);
}

export function spellcastingCard(input: {
  def: ClassDef;
  level: number;
  abilityMod: number;
  proficiency: number;
  extraNames?: string[] | null;
}): SpellcastingCard | null {
  if (!input.def.caster || !input.def.spellAbility) return null;
  const ability = input.def.spellAbility;
  const known = spellsForClass(input.def.id, input.level);
  const names = new Set(known.map((spell) => spell.name.toLowerCase()));
  const extras = (input.extraNames ?? [])
    .map((name) => name.trim())
    .filter((name) => name && !names.has(name.toLowerCase()));
  const spells = [
    ...known.map((spell) => ({
      name: spell.name,
      level: spell.level,
      text: spell.text,
      always: (spell.always ?? []).includes(input.def.id) && (spell.name !== "Catalytic Strike" || input.level >= 2) && (spell.name !== "Find Steed" || input.level >= 5),
    })),
    ...extras.map((name) => ({ name, level: 0, text: "Named on your card.", always: false })),
  ];
  return {
    ability,
    abilityLabel: ABILITY_LABEL[ability],
    saveDc: 8 + input.proficiency + input.abilityMod,
    attack: input.proficiency + input.abilityMod,
    cantrips: cantripCount(input.def, input.level),
    prepared: preparedCount(input.def, input.level),
    slots: spellSlots(input.def.caster, input.level),
    spells,
  };
}
