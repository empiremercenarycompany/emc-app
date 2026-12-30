/**
 * Class features for the sheet. SRD 5.2 (2024 rules).
 * Wording is the Company's short form, not the source text.
 * System Reference Document 5.2 by Wizards of the Coast LLC, CC BY 4.0.
 */

import type { AbilityName } from "./starting-array";

export type ArmorTraining = "light" | "medium" | "heavy" | "shields";
export type WeaponTraining = "simple" | "martial" | "finesse-or-light" | "monk";

export type ClassFeature = {
  level: number;
  name: string;
  text: string;
};

export type SubclassDef = {
  id: string;
  name: string;
  aliases: string[];
  features: ClassFeature[];
  /** Company homebrew. Not from SRD 5.2. */
  homebrew?: boolean;
};

export type CasterKind = "full" | "half" | "pact";

export type ClassDef = {
  id: string;
  name: string;
  hitDie: 6 | 8 | 10 | 12;
  saves: [AbilityName, AbilityName];
  armor: ArmorTraining[];
  weapons: WeaponTraining;
  unarmored: "barbarian" | "monk" | null;
  mastery: number[];
  caster: CasterKind | null;
  spellAbility: AbilityName | null;
  features: ClassFeature[];
  subclasses: SubclassDef[];
};

const ASI = "Add 2 to one ability, or 1 each to two abilities, or take a feat you qualify for. Your scores on this sheet are the record.";

function row(level: number, name: string, text: string): ClassFeature {
  return { level, name, text };
}

function masteryCount(counts: number[]): number[] {
  return counts;
}

const FIGHTER_MASTERY = masteryCount([3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6]);
const TWO = masteryCount(Array.from({ length: 20 }, () => 2));
const NONE = masteryCount(Array.from({ length: 20 }, () => 0));

export const CLASSES: ClassDef[] = [
  {
    id: "barbarian",
    name: "Barbarian",
    hitDie: 12,
    saves: ["strength", "constitution"],
    armor: ["light", "medium", "shields"],
    weapons: "martial",
    unarmored: "barbarian",
    mastery: TWO,
    caster: null,
    spellAbility: null,
    features: [
      row(1, "Rage", "Bonus action. While it lasts you have advantage on Strength checks and Strength saves, you deal extra damage on Strength attacks (2 while you are levels 1 to 8), and you resist bludgeoning, piercing, and slashing damage. It lasts until the end of your next turn. You can extend it with a bonus action on later turns, up to 10 minutes. It ends early if you don heavy armor or have the Incapacitated condition. Uses: 2 at levels 1 and 2, then 3 at levels 3 to 5. Regain one use on a short rest and all on a long rest."),
      row(1, "Unarmored Defense", "While you wear no armor, your AC is 10 plus your Dexterity modifier plus your Constitution modifier. You can still use a shield."),
      row(1, "Weapon Mastery", "You can use the mastery property of two kinds of weapons. After a long rest you can swap one of them."),
      row(2, "Danger Sense", "You have advantage on Dexterity saves against effects you can see, unless you are incapacitated."),
      row(2, "Reckless Attack", "When you make the first attack on your turn, you can attack recklessly. Until your next turn, you have advantage on Strength attacks, and attacks against you have advantage."),
      row(3, "Primal Knowledge", "You gain one more skill from the barbarian list: Animal Handling, Athletics, Intimidation, Nature, Perception, or Survival."),
      row(4, "Ability Score Improvement", ASI),
      row(5, "Extra Attack", "You attack twice, instead of once, when you take the Attack action."),
      row(5, "Fast Movement", "Your Speed increases by 10 feet while you are not wearing heavy armor."),
    ],
    subclasses: [
      {
        id: "berserker",
        name: "Path of the Berserker",
        aliases: ["berserker", "path of the berserker"],
        features: [
          row(3, "Frenzy", "If you use Reckless Attack while raging, the first creature you hit that turn with a Strength attack takes extra damage. Roll a number of d6s equal to your Rage Damage bonus (2d6 at levels 3 to 8) and add them together."),
        ],
      },
      {
        id: "lightning_vessel",
        name: "Path of the Lightning Vessel",
        aliases: ["lightning vessel", "path of the lightning vessel", "vessel"],
        homebrew: true,
        features: [
          row(3, "Galvanic Heart", "You have resistance to lightning damage. If you already have lightning resistance, such as from Armor of Lightning Resistance, you can reduce incoming lightning damage further by rolling a number of d6s equal to your Rage Damage bonus (2d6 at level 3). Apply that reduction after resistance."),
          row(3, "Unbound Storm", "While you are raging, you can use a bonus action to unleash Electrified Chains, Fulgurant Strike, or Lightning Step. Vessel Save DC equals 8 plus your proficiency bonus plus your Constitution modifier. See D&D Beyond sheet for Vessel Damage dice."),
          row(3, "Electrified Chains", "Bonus action while raging. Wrap your weapon in lightning chains. The next creature you hit this turn takes Vessel Damage and is ensnared until the start of your next turn. If it tries to move more than 10 feet, it makes a Strength (Athletics) check against your Vessel Save DC. On a failure it takes Vessel Damage again and its Speed becomes 0 until the start of your next turn. See D&D Beyond sheet for Vessel Damage dice."),
          row(3, "Fulgurant Strike", "When you hit a creature with a melee weapon, you can take a bonus action while raging to call lightning through the weapon. The target takes Vessel Damage, and each other creature in a 5-foot Emanation from the target makes a Dexterity save against your Vessel Save DC or takes the same damage. You have advantage on that save. See D&D Beyond sheet for Vessel Damage dice."),
          row(3, "Lightning Step", "Bonus action while raging. Move up to half your Speed. If you end that move within 5 feet of a creature, one creature of your choice there takes Vessel Damage. See D&D Beyond sheet for Vessel Damage dice."),
        ],
      },
    ],
  },
  {
    id: "fighter",
    name: "Fighter",
    hitDie: 10,
    saves: ["strength", "constitution"],
    armor: ["light", "medium", "heavy", "shields"],
    weapons: "martial",
    unarmored: null,
    mastery: FIGHTER_MASTERY,
    caster: null,
    spellAbility: null,
    features: [
      row(1, "Fighting Style", "You learn one Fighting Style. When you gain a fighter level you can swap it."),
      row(1, "Second Wind", "Bonus action. Regain 1d10 plus your fighter level in hit points. 2 uses at levels 1 to 3, 3 at levels 4 to 9, and 4 from level 10. Regain 1 use on a short rest and all on a long rest."),
      row(1, "Weapon Mastery", "You can use the mastery property of three kinds of weapons (four from level 4). After a long rest you can swap one of them."),
      row(2, "Action Surge", "On your turn you can take one extra action. You cannot use it to take the Magic action. One use until level 17, then two, and only once on a turn. It recharges on a short or long rest."),
      row(2, "Tactical Mind", "When you fail an ability check, you can spend a Second Wind use to add 1d10 to the check instead of healing. If the check still fails, you do not spend the use."),
      row(4, "Ability Score Improvement", ASI),
      row(5, "Extra Attack", "You attack twice, instead of once, when you take the Attack action."),
      row(5, "Tactical Shift", "When you use Second Wind, you can also move up to half your Speed without provoking opportunity attacks."),
    ],
    subclasses: [
      {
        id: "champion",
        name: "Champion",
        aliases: ["champion"],
        features: [
          row(3, "Improved Critical", "Your weapon attacks and unarmed strikes score a critical hit on a 19 or 20."),
          row(3, "Remarkable Athlete", "You have advantage on Initiative rolls and on Strength (Athletics) checks. Right after you score a critical hit, you can move up to half your Speed without provoking opportunity attacks."),
        ],
      },
    ],
  },
  {
    id: "monk",
    name: "Monk",
    hitDie: 8,
    saves: ["strength", "dexterity"],
    armor: [],
    weapons: "monk",
    unarmored: "monk",
    mastery: NONE,
    caster: null,
    spellAbility: null,
    features: [
      row(1, "Martial Arts", "While you are unarmored and not using a shield, you can use Dexterity for unarmed strikes and monk weapons, and your unarmed strike uses a d6. After you take the Attack action, you can make one unarmed strike as a bonus action."),
      row(1, "Unarmored Defense", "While you wear no armor and use no shield, your AC is 10 plus your Dexterity modifier plus your Wisdom modifier."),
      row(2, "Monk's Focus", "You have Focus Points equal to your monk level. You regain them all on a short or long rest. Focus Save DC equals 8 plus your Wisdom modifier plus your proficiency bonus."),
      row(2, "Flurry of Blows", "Spend 1 Focus Point to make two unarmed strikes as a bonus action."),
      row(2, "Patient Defense", "Take the Disengage action as a bonus action. Alternatively, spend 1 Focus Point to take both the Disengage and Dodge actions as a bonus action."),
      row(2, "Step of the Wind", "Take the Dash action as a bonus action. Alternatively, spend 1 Focus Point to take both the Disengage and Dash actions as a bonus action, and your jump distance doubles for the turn."),
      row(2, "Unarmored Movement", "While you are unarmored and not using a shield, your Speed increases by 10 feet."),
      row(2, "Uncanny Metabolism", "When you roll Initiative, you can regain all expended Focus Points. When you do, roll your Martial Arts die and regain hit points equal to your monk level plus the number rolled. Once you use this feature, you cannot use it again until you finish a long rest."),
      row(3, "Deflect Attacks", "When an attack hits you and deals bludgeoning, piercing, or slashing damage, you can take a reaction to reduce the damage by 1d10 plus your Dexterity modifier plus your monk level. If you reduce it to 0, you can spend 1 Focus Point to redirect the blow. The target makes a Dexterity save against your Focus Save DC or takes two rolls of your Martial Arts die plus your Dexterity modifier."),
      row(4, "Ability Score Improvement", ASI),
      row(4, "Slow Fall", "You can reduce falling damage by five times your monk level."),
      row(5, "Extra Attack", "You attack twice, instead of once, when you take the Attack action."),
      row(5, "Stunning Strike", "Once a turn, when you hit with a monk weapon or unarmed strike, you can spend 1 Focus Point. The target makes a Constitution save (DC 8 plus your Wisdom modifier plus your proficiency bonus) or is stunned until the start of your next turn."),
    ],
    subclasses: [
      {
        id: "open_hand",
        name: "Warrior of the Open Hand",
        aliases: ["open hand", "warrior of the open hand", "way of the open hand"],
        features: [
          row(3, "Open Hand Technique", "When you hit with Flurry of Blows, you can add one effect: the target cannot take opportunity attacks until the start of your next turn, or it makes a Dexterity save or falls prone, or it makes a Strength save or is pushed 15 feet."),
        ],
      },
      {
        id: "mystic_brews",
        name: "Warrior of Mystic Brews",
        aliases: ["mystic brews", "warrior of mystic brews", "drunken master", "way of the drunken master"],
        homebrew: true,
        features: [
          row(3, "Bonus Proficiencies", "You gain proficiency with Brewer's Supplies and one skill of your choice, such as Culture."),
          row(3, "Drunken Technique", "When you spend a Focus Point on Patient Defense, your Speed increases by 10 feet until the end of your turn, and you can make one unarmed strike as part of that bonus action."),
        ],
      },
    ],
  },
  {
    id: "paladin",
    name: "Paladin",
    hitDie: 10,
    saves: ["wisdom", "charisma"],
    armor: ["light", "medium", "heavy", "shields"],
    weapons: "martial",
    unarmored: null,
    mastery: TWO,
    caster: "half",
    spellAbility: "charisma",
    features: [
      row(1, "Lay on Hands", "You have a pool of 5 hit points times your paladin level. As a bonus action you can touch a creature and restore any number of those points, or spend 5 to end the poisoned condition on it. The pool refills on a long rest."),
      row(1, "Spellcasting", "Charisma is your spellcasting ability. You prepare paladin spells and regain spent slots on a long rest. An alchemical focus or company insignia can be your focus."),
      row(1, "Weapon Mastery", "You can use the mastery property of two kinds of weapons. After a long rest you can swap one of them."),
      row(2, "Fighting Style", "You learn one Fighting Style. When you gain a paladin level you can swap it."),
      row(2, "Paladin's Smite", "Catalytic Strike is always prepared and does not count against the number you can prepare. Once per long rest you can cast it without spending a spell slot."),
      row(3, "Oath Surge", "You can use Oath Surge twice between rests. You regain one use on a short rest and all on a long rest. Divine Sense uses a use to know the location of celestials, fiends, and undead within 60 feet."),
      row(4, "Ability Score Improvement", ASI),
      row(5, "Extra Attack", "You attack twice, instead of once, when you take the Attack action."),
      row(5, "Faithful Steed", "You always have Find Steed prepared. You can cast it once without a spell slot, and you regain that on a long rest."),
    ],
    subclasses: [
      {
        id: "devotion",
        name: "Oath of Devotion",
        aliases: ["devotion", "oath of devotion"],
        features: [
          row(3, "Tempered Edge", "Oath Surge, bonus action. For 10 minutes one weapon you hold adds your Charisma modifier to its attack rolls (minimum +1) and sheds bright light."),
        ],
      },
    ],
  },
  {
    id: "ranger",
    name: "Ranger",
    hitDie: 10,
    saves: ["strength", "dexterity"],
    armor: ["light", "medium", "shields"],
    weapons: "martial",
    unarmored: null,
    mastery: TWO,
    caster: "half",
    spellAbility: "wisdom",
    features: [
      row(1, "Spellcasting", "Wisdom is your spellcasting ability. You prepare ranger spells and regain spent slots on a long rest. A druidic focus can be your focus."),
      row(1, "Favored Enemy", "Hunter's Mark is always prepared and does not count against the number you can prepare. You can cast it without a spell slot a few times (2 at levels 1 to 4, 3 from level 5). You regain all of those uses on a long rest."),
      row(1, "Weapon Mastery", "You can use the mastery property of two kinds of weapons. After a long rest you can swap one of them."),
      row(2, "Deft Explorer", "You gain expertise in one skill you already know, and you learn two languages of your choice."),
      row(2, "Fighting Style", "You learn one Fighting Style. When you gain a ranger level you can swap it."),
      row(4, "Ability Score Improvement", ASI),
      row(5, "Extra Attack", "You attack twice, instead of once, when you take the Attack action."),
    ],
    subclasses: [
      {
        id: "hunter",
        name: "Hunter",
        aliases: ["hunter"],
        features: [
          row(3, "Hunter's Lore", "While a creature is marked by your Hunter's Mark, you know whether it has immunity, resistance, or vulnerability to any damage."),
          row(3, "Hunter's Prey", "Choose Colossus Slayer or Horde Breaker. Colossus Slayer: once on each of your turns when you hit a creature with a weapon, you can deal an extra 1d8 damage if that creature is missing any hit points. Horde Breaker: once on each of your turns when you make a weapon attack, you can make another attack with the same weapon against a different creature within 5 feet of the original target and within the weapon's range."),
        ],
      },
    ],
  },
  {
    id: "rogue",
    name: "Rogue",
    hitDie: 8,
    saves: ["dexterity", "intelligence"],
    armor: ["light"],
    weapons: "finesse-or-light",
    unarmored: null,
    mastery: TWO,
    caster: null,
    spellAbility: null,
    features: [
      row(1, "Expertise", "Choose two skills you know, or one skill and thieves' tools. Your proficiency bonus is doubled for those."),
      row(1, "Sneak Attack", "Once a turn, when you hit with a finesse or ranged weapon and you had advantage, or an ally is within 5 feet of the target and you did not have disadvantage, add 1d6 at level 1. The dice become 2d6 at level 3 and 3d6 at level 5."),
      row(1, "Thieves' Cant", "You know the thieves' coded language and the signs left in a settlement."),
      row(1, "Weapon Mastery", "You can use the mastery property of two kinds of weapons. After a long rest you can swap one of them."),
      row(2, "Cunning Action", "You can take the Dash, Disengage, or Hide action as a bonus action."),
      row(4, "Ability Score Improvement", ASI),
      row(5, "Cunning Strike", "When you deal Sneak Attack damage, you can forgo one of the dice to add an effect, such as a poison save or knocking the target prone."),
      row(5, "Uncanny Dodge", "When an attacker you can see hits you, you can use your reaction to halve the damage."),
    ],
    subclasses: [
      {
        id: "thief",
        name: "Thief",
        aliases: ["thief"],
        features: [
          row(3, "Fast Hands", "As a bonus action you can make a Sleight of Hand check, use an object, or take the Magic action to use a magic item that takes an action."),
          row(3, "Second-Story Work", "You gain a climb speed equal to your Speed. When you jump, the distance increases by a number of feet equal to your Dexterity modifier."),
        ],
      },
      {
        id: "phantom",
        name: "Phantom",
        aliases: ["phantom"],
        homebrew: true,
        features: [
          row(3, "Whispers of the Dead", "After a short or long rest, choose one skill or tool proficiency you lack and gain it. You lose that proficiency when you use this feature again to choose a different one."),
          row(3, "Wails from the Grave", "Immediately after you deal Sneak Attack damage, you can target a second creature you can see within 30 feet of the first. Roll half your Sneak Attack dice, rounded up (1d6 at level 3). That creature takes necrotic damage equal to the roll. Uses equal your Dexterity modifier (minimum 1). You regain all uses on a long rest."),
        ],
      },
    ],
  },
  {
    id: "druid",
    name: "Druid",
    hitDie: 8,
    saves: ["intelligence", "wisdom"],
    armor: ["light", "shields"],
    weapons: "simple",
    unarmored: null,
    mastery: NONE,
    caster: "full",
    spellAbility: "wisdom",
    features: [
      row(1, "Druidic", "You know the Druidic language, and you can leave hidden signs that other druids can read."),
      row(1, "Primal Order", "Choose Magician or Warden. Magician gives you one extra cantrip and lets you add your Wisdom modifier to Intelligence checks. Warden gives you training with martial weapons and medium armor."),
      row(1, "Spellcasting", "Wisdom is your spellcasting ability. You prepare druid spells and regain spent slots on a long rest. A druidic focus can be your focus."),
      row(2, "Wild Shape", "As a bonus action you can become a beast you have seen, of a challenge that fits your level. You have 2 uses. Regain one on a short rest and all on a long rest. You can also spend a spell slot to shape again."),
      row(2, "Wild Companion", "You can cast Find Familiar without a spell slot by spending a use of Wild Shape. The familiar is a fey instead of a beast."),
      row(4, "Ability Score Improvement", ASI),
      row(5, "Wild Resurgence", "Once a turn you can spend a spell slot to regain a use of Wild Shape, or spend a use of Wild Shape to regain a spell slot of a level no higher than your Wisdom modifier."),
    ],
    subclasses: [
      {
        id: "land",
        name: "Circle of the Land",
        aliases: ["land", "circle of the land"],
        features: [
          row(3, "Circle of the Land", "Choose arid, polar, temperate, or tropical land. That land's circle spells are always prepared and do not count against the number you can prepare."),
          row(3, "Land's Aid", "As a magic action you can spend a use of Wild Shape. Each creature of your choice within 10 feet makes a Constitution save or takes 2d6 necrotic damage, and one creature you can see within 10 feet regains 2d6 hit points."),
        ],
      },
    ],
  },
  {
    id: "bard",
    name: "Bard",
    hitDie: 8,
    saves: ["dexterity", "charisma"],
    armor: ["light"],
    weapons: "simple",
    unarmored: null,
    mastery: NONE,
    caster: "full",
    spellAbility: "charisma",
    features: [
      row(1, "Bardic Inspiration", "As a bonus action, give one creature within 60 feet a Bardic Inspiration die. They can add it to one ability check, attack roll, or save within the hour. Uses equal your Charisma modifier, minimum 1. Regain on a long rest, and on a short rest from level 5."),
      row(1, "Spellcasting", "You cast bard spells with Charisma."),
      row(2, "Expertise", "Choose two skills you are proficient in. Your proficiency bonus is doubled for them."),
      row(2, "Jack of All Trades", "Add half your proficiency bonus, rounded down, to ability checks that do not already use it."),
      row(3, "Bard Subclass", "Choose a bard subclass."),
      row(4, "Ability Score Improvement", ASI),
      row(5, "Font of Inspiration", "You regain all Bardic Inspiration uses on a short or long rest."),
    ],
    subclasses: [
      {
        id: "lore",
        name: "College of Lore",
        aliases: ["lore", "college of lore"],
        features: [
          row(3, "Cutting Words", "When a creature you can see within 60 feet makes an attack roll, ability check, or damage roll, use your reaction to spend a Bardic Inspiration use and subtract the die from the roll."),
        ],
      },
    ],
  },
  {
    id: "cleric",
    name: "Cleric",
    hitDie: 8,
    saves: ["wisdom", "charisma"],
    armor: ["light", "medium", "shields"],
    weapons: "simple",
    unarmored: null,
    mastery: NONE,
    caster: "full",
    spellAbility: "wisdom",
    features: [
      row(1, "Spellcasting", "You cast cleric spells with Wisdom."),
      row(1, "Divine Order", "Choose Protector or Thaumaturge. Protector grants martial weapons and heavy armor. Thaumaturge grants one extra cantrip."),
      row(2, "Channel Divinity", "You can channel divine power. Uses recharge on a rest as the class table says."),
      row(3, "Cleric Subclass", "Choose a cleric subclass."),
      row(4, "Ability Score Improvement", ASI),
      row(5, "Sear Undead", "When you use Turn Undead, each undead that fails also takes radiant damage."),
    ],
    subclasses: [
      {
        id: "life",
        name: "Life Domain",
        aliases: ["life", "life domain"],
        features: [row(3, "Disciple of Life", "When a spell of level 1 or higher restores hit points, the creature regains extra hit points equal to 2 plus the spell's level.")],
      },
    ],
  },
  {
    id: "sorcerer",
    name: "Sorcerer",
    hitDie: 6,
    saves: ["constitution", "charisma"],
    armor: [],
    weapons: "simple",
    unarmored: null,
    mastery: NONE,
    caster: "full",
    spellAbility: "charisma",
    features: [
      row(1, "Spellcasting", "You cast sorcerer spells with Charisma."),
      row(1, "Innate Sorcery", "As a bonus action, your spell save DC and spell attacks gain +1 for 1 minute. Uses equal 2, regained on a long rest."),
      row(2, "Font of Magic", "You have Sorcery Points equal to your sorcerer level. You can turn slots into points and points into slots."),
      row(2, "Metamagic", "Choose two Metamagic options."),
      row(3, "Sorcerer Subclass", "Choose a sorcerer subclass."),
      row(4, "Ability Score Improvement", ASI),
      row(5, "Sorcerous Restoration", "On a short rest, regain Sorcery Points equal to half your level, rounded down, once per long rest."),
    ],
    subclasses: [
      {
        id: "draconic",
        name: "Draconic Sorcery",
        aliases: ["draconic", "draconic sorcery"],
        features: [row(3, "Draconic Resilience", "Your hit point maximum increases by 3, and by 1 again at each later sorcerer level. Unarmored AC is 10 plus Dexterity and Charisma.")],
      },
    ],
  },
  {
    id: "warlock",
    name: "Warlock",
    hitDie: 8,
    saves: ["wisdom", "charisma"],
    armor: ["light"],
    weapons: "simple",
    unarmored: null,
    mastery: NONE,
    caster: "pact",
    spellAbility: "charisma",
    features: [
      row(1, "Eldritch Invocations", "Choose invocations known from the warlock table."),
      row(1, "Pact Magic", "You cast warlock spells with Charisma. Pact slots return on a short or long rest."),
      row(3, "Warlock Subclass", "Choose a warlock subclass."),
      row(4, "Ability Score Improvement", ASI),
      row(5, "Contact Patron", "You can cast Contact Other Plane once without a slot. Regain on a long rest."),
    ],
    subclasses: [
      {
        id: "fiend",
        name: "Fiend Patron",
        aliases: ["fiend", "fiend patron"],
        features: [row(3, "Dark One's Blessing", "When you reduce a creature to 0 hit points, you gain temporary hit points equal to your Charisma modifier plus your warlock level.")],
      },
    ],
  },
  {
    id: "wizard",
    name: "Wizard",
    hitDie: 6,
    saves: ["intelligence", "wisdom"],
    armor: [],
    weapons: "simple",
    unarmored: null,
    mastery: NONE,
    caster: "full",
    spellAbility: "intelligence",
    features: [
      row(1, "Spellcasting", "You cast wizard spells with Intelligence. Your spellbook starts with six level 1 spells."),
      row(1, "Ritual Adept", "You can cast a ritual spell from your spellbook without preparing it."),
      row(1, "Arcane Recovery", "Once per day on a short rest, recover spell slots whose combined level is half your wizard level, rounded up."),
      row(2, "Scholar", "Choose one skill you are proficient in from Arcana, History, Investigation, Medicine, Nature, or Religion. You gain Expertise in it."),
      row(3, "Wizard Subclass", "Choose a wizard subclass."),
      row(4, "Ability Score Improvement", ASI),
      row(5, "Memorize Spell", "On a short rest, replace one prepared spell with another from your spellbook."),
    ],
    subclasses: [
      {
        id: "evoker",
        name: "Evoker",
        aliases: ["evoker", "evocation"],
        features: [row(3, "Sculpt Spells", "When you cast an evocation that forces a save, choose creatures equal to 1 plus the spell level. They automatically succeed and take no damage.")],
      },
    ],
  },
];

const BY_NAME = new Map<string, ClassDef>();
for (const rowDef of CLASSES) {
  BY_NAME.set(rowDef.id, rowDef);
  BY_NAME.set(rowDef.name.toLowerCase(), rowDef);
}

export function classByName(name: string | null | undefined): ClassDef | null {
  const key = (name ?? "").trim().toLowerCase();
  if (!key) return null;
  return BY_NAME.get(key) ?? null;
}

export function masteryAt(def: ClassDef, level: number): number {
  const index = Math.min(20, Math.max(1, Math.floor(level))) - 1;
  return def.mastery[index] ?? 0;
}

export function classFeaturesAt(def: ClassDef, level: number): ClassFeature[] {
  const safe = Math.floor(level);
  return def.features.filter((feature) => feature.level <= safe);
}

export function subclassByName(def: ClassDef, name: string | null | undefined): SubclassDef | null {
  const key = (name ?? "").trim().toLowerCase();
  if (!key) return null;
  for (const subclass of def.subclasses) {
    if (subclass.id === key || subclass.name.toLowerCase() === key) return subclass;
    if (subclass.aliases.some((alias) => alias === key || key.includes(alias))) return subclass;
  }
  return null;
}

export function subclassFeaturesAt(def: ClassDef, name: string | null | undefined, level: number): ClassFeature[] {
  const sub = subclassByName(def, name);
  if (!sub || level < 3) return [];
  return sub.features.filter((feature) => feature.level <= level);
}

export function sneakAttackDice(level: number): number {
  return Math.max(1, Math.ceil(Math.max(1, level) / 2));
}

export function rageDamage(level: number): number {
  if (level >= 16) return 4;
  if (level >= 9) return 3;
  return 2;
}

export function expertiseSlots(def: ClassDef | null, level: number): number {
  if (!def) return 0;
  if (def.id === "rogue") return level >= 6 ? 4 : 2;
  if (def.id === "ranger") {
    if (level >= 9) return 2;
    if (level >= 2) return 1;
  }
  return 0;
}

export function monkDie(level: number): string {
  if (level >= 17) return "1d12";
  if (level >= 11) return "1d10";
  if (level >= 5) return "1d8";
  return "1d6";
}

export function speedBonus(def: ClassDef | null, level: number, unarmored: boolean): number {
  if (!def || def.id !== "monk" || !unarmored) {
    if (def?.id === "barbarian" && level >= 5) return 10;
    return 0;
  }
  if (level >= 18) return 30;
  if (level >= 14) return 25;
  if (level >= 10) return 20;
  if (level >= 6) return 15;
  if (level >= 2) return 10;
  return 0;
}
