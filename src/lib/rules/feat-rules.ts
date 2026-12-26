/**
 * Origin feats and fighting styles, in short table language.
 * Stored ids stay Crafter, Tough, and the rest. Display names come from featLabel.
 */

export type FeatRule = {
  id: string;
  text: string;
};

export const FEAT_RULES: FeatRule[] = [
  { id: "Alert", text: "When you roll Initiative, you can add your Proficiency Bonus to the roll. Immediately after you roll Initiative, you can swap your Initiative with the Initiative of one willing ally in the same combat. You can't make this swap if you or the ally has the Incapacitated condition." },
  { id: "Skilled", text: "You gain proficiency in any combination of three skills or tools." },
  { id: "Savage Attacker", text: "Once on each of your turns when you hit with a weapon, you can roll the weapon's damage dice a second time and use either result." },
  { id: "Crafter", text: "You know three artisan's tools. You can craft a piece of gear at a discount, and you can make a simple item quickly during a rest." },
  { id: "Tough", text: "Your hit point maximum increases by 2 for every character level you have. It keeps pace when you gain a level." },
  { id: "Healer", text: "With a healer's kit you can restore hit points to a creature (a die plus your proficiency bonus). When you roll dice to restore hit points, you can reroll them and must use the new roll." },
  { id: "Lucky", text: "You have luck points equal to your proficiency bonus. Spend one to give yourself advantage, to impose disadvantage on an attack against you, or to reroll a die. You regain the points on a long rest." },
  { id: "Brawler", text: "You are proficient with improvised weapons, and they deal 1d4 damage. When you hit with an unarmed strike, you can deal 1d4 plus your Strength modifier, and you can push or grapple as part of that hit." },
  { id: "Tavern Brawler", text: "You are proficient with improvised weapons, and they deal 1d4 damage. When you hit with an unarmed strike, you can deal 1d4 plus your Strength modifier, and you can push or grapple as part of that hit." },
  { id: "Musician", text: "You have proficiency with three musical instruments. After a short or long rest you can play and give Heroic Inspiration to allies who hear the song. The number of allies is equal to your proficiency bonus." },
  { id: "Archery", text: "You gain a +2 bonus to attack rolls you make with ranged weapons." },
  { id: "Defense", text: "While you are wearing light, medium, or heavy armor, you gain a +1 bonus to Armor Class." },
  { id: "Great Weapon Fighting", text: "When you roll damage for a melee attack with a weapon you are holding in two hands, you can treat any 1 or 2 on a damage die as a 3. The weapon must have the Two-Handed or Versatile property." },
  { id: "Two-Weapon Fighting", text: "When you make the extra attack from a Light weapon, you can add your ability modifier to that attack's damage if you are not already adding it." },
];

const BY_ID = new Map(FEAT_RULES.map((row) => [row.id.toLowerCase(), row]));

export function featRule(id: string | null | undefined): FeatRule | null {
  const key = (id ?? "").trim().toLowerCase();
  if (!key) return null;
  return BY_ID.get(key) ?? null;
}

/** Fighting Style feats printed in SRD 5.2. Dueling and Protection are not in that list. */
export const FIGHTING_STYLES = ["Archery", "Defense", "Great Weapon Fighting", "Two-Weapon Fighting"] as const;

export function isFightingStyle(id: string | null | undefined): boolean {
  const key = (id ?? "").trim().toLowerCase();
  return FIGHTING_STYLES.some((style) => style.toLowerCase() === key);
}

export const CONDITIONS = [
  { id: "blinded", name: "Blinded", text: "You cannot see. Attack rolls against you have advantage, and your attacks have disadvantage." },
  { id: "charmed", name: "Charmed", text: "You cannot harm the charmer, and the charmer has advantage on social checks against you." },
  { id: "deafened", name: "Deafened", text: "You cannot hear. You fail any check that requires hearing." },
  { id: "frightened", name: "Frightened", text: "While you can see the source, you have disadvantage on checks and attacks, and you cannot move closer to it." },
  { id: "grappled", name: "Grappled", text: "Your Speed is 0. Attack rolls have disadvantage against any target other than the grappler. The condition ends if the grappler cannot hold you, or if you are moved out of reach." },
  { id: "incapacitated", name: "Incapacitated", text: "You cannot take an action, a bonus action, or a reaction." },
  { id: "invisible", name: "Invisible", text: "You cannot be seen. Attacks against you have disadvantage, and your attacks have advantage." },
  { id: "paralyzed", name: "Paralyzed", text: "You are incapacitated, your Speed is 0, and you fail Strength and Dexterity saves. Hits from within 5 feet are critical hits." },
  { id: "petrified", name: "Petrified", text: "You are incapacitated and turned to stone. You resist all damage and are immune to poison." },
  { id: "poisoned", name: "Poisoned", text: "You have disadvantage on attack rolls and ability checks." },
  { id: "prone", name: "Prone", text: "Your melee attacks have disadvantage. Attacks within 5 feet have advantage against you. Standing costs half your Speed." },
  { id: "restrained", name: "Restrained", text: "Your Speed is 0. Attacks against you have advantage, your attacks have disadvantage, and you have disadvantage on Dexterity saves." },
  { id: "stunned", name: "Stunned", text: "You are incapacitated, you fail Strength and Dexterity saves, and attacks against you have advantage." },
  { id: "unconscious", name: "Unconscious", text: "You drop what you are holding, fall prone, and fail Strength and Dexterity saves. Hits from within 5 feet are critical hits." },
] as const;

export const EXHAUSTION_TEXT =
  "Each level subtracts 2 from your d20 tests and cuts your Speed by 5 feet. Level 6 is death. A long rest removes one level, unless you are already dead.";

export const INSPIRATION_TEXT =
  "Spend Heroic Inspiration to reroll any die you just rolled. You must use the new roll. You can hold only one.";
