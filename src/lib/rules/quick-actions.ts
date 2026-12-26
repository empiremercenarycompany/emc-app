/**
 * Quick Actions for the Overview tab. Grouped by Action, Bonus Action, Reaction, and Free.
 */

import { monkDie, rageDamage, sneakAttackDice } from "./classes";
import { ACHILLES_HEEL_PLAYER_TEXT, BLOOD_TEMPERED_TEXT, hasHexSpell, hasLightningArmor } from "./custom-traits";
import { hasAchillesHeel, hasBloodTempered, isStormGiant } from "./feature-uses";
import { formatModifier } from "./modifiers";

export type QuickActionGroupId = "action" | "bonus" | "reaction" | "free";

export type QuickAction = {
  id: string;
  name: string;
  text: string;
  badge?: string;
};

export type QuickActionGroup = {
  id: QuickActionGroupId;
  label: string;
  items: QuickAction[];
};

export type QuickActionInput = {
  classId: string | null;
  subclassId: string | null;
  level: number;
  proficiency: number;
  dexMod: number;
  wisMod: number;
  conMod: number;
  raging: boolean;
  whispersPick: string | null;
  recordedSpells: string[] | null;
  traits: string[];
  species: string | null;
  speciesOption: string | null;
  lightningArmor: boolean;
};

export function focusSaveDc(proficiency: number, wisMod: number): number {
  return 8 + proficiency + wisMod;
}

export function vesselSaveDc(proficiency: number, conMod: number): number {
  return 8 + proficiency + conMod;
}

export function wailsDice(level: number): number {
  return Math.ceil(sneakAttackDice(level) / 2);
}

export function buildQuickActions(input: QuickActionInput): QuickActionGroup[] {
  const groups: QuickActionGroup[] = [];
  const action: QuickAction[] = [];
  const bonus: QuickAction[] = [];
  const reaction: QuickAction[] = [];
  const free: QuickAction[] = [];
  const level = input.level;
  const champion = input.classId === "fighter" && input.subclassId === "champion" && level >= 3;
  const mystic = input.classId === "monk" && input.subclassId === "mystic_brews" && level >= 3;
  const phantom = input.classId === "rogue" && input.subclassId === "phantom" && level >= 3;
  const vessel = input.classId === "barbarian" && input.subclassId === "lightning_vessel" && level >= 3;
  const focusDc = focusSaveDc(input.proficiency, input.wisMod);
  const vesselDc = vesselSaveDc(input.proficiency, input.conMod);

  if (input.classId === "monk" && level >= 1) {
    action.push({
      id: "monk_attack",
      name: "Attack",
      text: `Unarmed strike or a monk weapon. Martial Arts die ${monkDie(level)}.`,
    });
    if (level >= 1) {
      bonus.push({
        id: "martial_arts",
        name: "Martial Arts",
        text: "After the Attack action, make one unarmed strike as a bonus action. No Focus Point.",
      });
    }
    if (level >= 2) {
      bonus.push({
        id: "flurry",
        name: "Flurry of Blows",
        text: "Spend 1 Focus Point. Make two unarmed strikes as a bonus action.",
      });
      bonus.push({
        id: "patient_defense",
        name: "Patient Defense",
        text: mystic
          ? "Bonus action: Disengage. Spend 1 Focus Point: Disengage and Dodge, then Drunken Technique gives +10 feet of Speed until the end of your turn and one unarmed strike as part of that bonus action."
          : "Bonus action: Disengage. Spend 1 Focus Point: Disengage and Dodge.",
        badge: mystic ? "Homebrew" : undefined,
      });
      bonus.push({
        id: "step_of_the_wind",
        name: "Step of the Wind",
        text: "Bonus action: Dash. Spend 1 Focus Point: Disengage and Dash, and your jump distance doubles for the turn.",
      });
    }
    if (level >= 3) {
      reaction.push({
        id: "deflect_attacks",
        name: "Deflect Attacks",
        text: `Reduce bludgeoning, piercing, or slashing damage by 1d10 plus Dexterity (${formatModifier(input.dexMod)}) plus monk level ${level}. If you reduce it to 0, spend 1 Focus Point to redirect for two Martial Arts dice. Focus Save DC ${focusDc}.`,
      });
    }
    free.push({
      id: "focus_dc",
      name: "Focus Save DC",
      text: `${focusDc}. 8 plus proficiency bonus plus Wisdom modifier.`,
      badge: `DC ${focusDc}`,
    });
  }

  if (input.classId === "rogue" && level >= 1) {
    action.push({
      id: "rogue_attack",
      name: "Attack",
      text: `Finesse or ranged weapon. Sneak Attack ${sneakAttackDice(level)}d6 once a turn when it applies.`,
      badge: `Sneak Attack ${sneakAttackDice(level)}d6`,
    });
    if (level >= 2) {
      bonus.push({
        id: "cunning_action",
        name: "Cunning Action",
        text: "Dash, Disengage, or Hide as a bonus action.",
      });
    }
    if (hasHexSpell(input.recordedSpells)) {
      bonus.push({
        id: "hex",
        name: "Hex",
        text: "Bonus action. Mark a creature. Your attacks deal extra necrotic damage, and the target has disadvantage on one ability.",
      });
    }
    if (phantom) {
      free.push({
        id: "wails",
        name: "Wails from the Grave",
        text: `After Sneak Attack damage, a second creature within 30 feet takes ${wailsDice(level)}d6 necrotic damage. Uses equal your Dexterity modifier (minimum 1).`,
        badge: "Homebrew",
      });
      free.push({
        id: "whispers",
        name: "Whispers of the Dead",
        text: input.whispersPick
          ? `This rest: ${input.whispersPick}. Choose again after a short or long rest.`
          : "After a short or long rest, gain one skill or tool proficiency you lack.",
      });
    }
  }

  if (input.classId === "barbarian" && level >= 1) {
    bonus.push({
      id: "rage",
      name: input.raging ? "Rage (active)" : "Rage",
      text: input.raging
        ? "You are raging. Extra Strength damage, resistance to bludgeoning, piercing, and slashing, and advantage on Strength checks and saves."
        : "Bonus action. Enter a rage. Uses recharge one on a short rest and all on a long rest.",
      badge: input.raging ? "Raging" : undefined,
    });
    if (vessel && input.raging) {
      bonus.push({
        id: "electrified_chains",
        name: "Electrified Chains",
        text: `Bonus action. Vessel Save DC ${vesselDc}. See D&D Beyond sheet for Vessel Damage dice.`,
      });
      bonus.push({
        id: "fulgurant_strike",
        name: "Fulgurant Strike",
        text: `Bonus action after a melee hit. Vessel Save DC ${vesselDc}. See D&D Beyond sheet for Vessel Damage dice.`,
      });
      bonus.push({
        id: "lightning_step",
        name: "Lightning Step",
        text: `Bonus action. Move up to half your Speed. See D&D Beyond sheet for Vessel Damage dice.`,
      });
    }
    if (vessel) {
      const extra = rageDamage(level);
      free.push({
        id: "lightning_resist",
        name: "Lightning resistance",
        text: input.lightningArmor
          ? `Galvanic Heart and Armor of Lightning Resistance. Incoming lightning is resisted, then reduced by ${extra}d6.`
          : "Galvanic Heart. You have resistance to lightning damage.",
        badge: "Homebrew",
      });
    }
    if (isStormGiant(input.species, input.speciesOption, input.traits)) {
      reaction.push({
        id: "storms_thunder",
        name: "Storm's Thunder",
        text: "When a creature you can see within 60 feet hits you, deal 1d8 thunder damage.",
      });
    }
  }

  if (input.classId === "fighter" && level >= 1) {
    action.push({
      id: "fighter_attack",
      name: "Attack",
      text: champion ? "Weapon attack or unarmed strike. A 19 or 20 is a critical hit." : "Weapon attack or unarmed strike.",
      badge: champion ? "Crit 19-20" : undefined,
    });
    if (level >= 2) {
      action.push({
        id: "action_surge",
        name: "Action Surge",
        text: "Take one extra action. You cannot use it to take the Magic action.",
      });
    }
    bonus.push({
      id: "second_wind",
      name: "Second Wind",
      text: "Bonus action. Regain 1d10 plus your fighter level in hit points.",
    });
    if (champion) {
      free.push({
        id: "improved_critical",
        name: "Improved Critical",
        text: "Weapon attacks and unarmed strikes score a critical hit on a 19 or 20.",
        badge: "Crit 19-20",
      });
      free.push({
        id: "remarkable_athlete",
        name: "Remarkable Athlete",
        text: "Advantage on Initiative and Strength (Athletics). After a critical hit, move up to half your Speed without opportunity attacks.",
      });
    }
  }

  if (hasBloodTempered(input.traits)) {
    reaction.push({
      id: "blood_tempered",
      name: "Blood-Tempered",
      text: BLOOD_TEMPERED_TEXT,
    });
  }
  if (hasAchillesHeel(input.traits)) {
    free.push({
      id: "achilles_heel",
      name: "Achilles' Heel",
      text: ACHILLES_HEEL_PLAYER_TEXT,
    });
  }

  if (action.length) groups.push({ id: "action", label: "Action", items: action });
  if (bonus.length) groups.push({ id: "bonus", label: "Bonus Action", items: bonus });
  if (reaction.length) groups.push({ id: "reaction", label: "Reaction", items: reaction });
  if (free.length) groups.push({ id: "free", label: "Free", items: free });
  return groups;
}

export function lightningArmorFromTraits(traits: string[]): boolean {
  return hasLightningArmor(traits);
}
