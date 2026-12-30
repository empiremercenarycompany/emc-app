/**
 * Numbers a player needs on the sheet. SRD 5.2 (2024 rules).
 * A character with no class, who is not inducted, stays on the townsperson hit points.
 */

import { abilityModifier, formatModifier } from "./modifiers";
import { GAMING_SETS, TOOL_LABELS, backgroundById, featLabel } from "./backgrounds";
import { armorById, armorClassParts, type ArmorDef } from "./armor";
import { classByName, classFeaturesAt, expertiseSlots, masteryAt, monkDie, rageDamage, sneakAttackDice, speedBonus, subclassByName, subclassFeaturesAt, type ClassDef } from "./classes";
import { CONDITIONS, EXHAUSTION_TEXT, FIGHTING_STYLES, INSPIRATION_TEXT, featRule, isFightingStyle } from "./feat-rules";
import { classMaxHp, hitDieLabel, townsfolkHp } from "./hit-points";
import { isToughFeat } from "./pending-names";
import { normalizePlay, type PlayState } from "./play-state";
import { speciesLabel } from "./species-names";
import { SPELLS, spellcastingCard, type SpellcastingCard } from "./spells";
import { ABILITIES, type AbilityName, type AbilityScores } from "./starting-array";
import { WEAPONS, magicBonusFromName, weaponById, weaponFromName, weaponProperties, MASTERY_TEXT, type WeaponDef } from "./weapons";
import { weaponRange } from "./weapon-range";
import { skillLabel } from "./skill-names";
import { carrySize, carryingCapacity } from "./carry";
import { featureCounters, type FeatureCounter } from "./feature-uses";
import { hasLightningArmor, traitLines } from "./custom-traits";
import { buildQuickActions, focusSaveDc, vesselSaveDc, type QuickActionGroup } from "./quick-actions";

const SAVE_LABEL: Record<AbilityName, string> = {
  strength: "Strength",
  dexterity: "Dexterity",
  constitution: "Constitution",
  intelligence: "Intelligence",
  wisdom: "Wisdom",
  charisma: "Charisma",
};

export type CombatInput = {
  rank: string | null;
  className: string | null;
  subclassName: string | null;
  level: number;
  inducted: boolean;
  scores: AbilityScores;
  species: string | null;
  speciesOption: string | null;
  originFeat: string | null;
  humanFeat: string | null;
  featNames: string[] | null;
  backgroundId: string | null;
  toolId: string | null;
  grantedLanguages: string[] | null;
  grantedWeapons: string[] | null;
  skillIds: string[];
  recordedAttacks: string[] | null;
  recordedSpells: string[] | null;
  recordedFeatures?: string[] | null;
  subclassFeatures?: string | null;
  subclassSpells?: string | null;
  recordedAc: number | null;
  recordedSpeed: number | null;
  initiativeExtra: number;
  initiativeNote: string | null;
  backgroundBonus: unknown;
  play: unknown;
};

export type SaveRow = {
  id: AbilityName;
  label: string;
  modifier: number;
  proficient: boolean;
};

export type AttackRow = {
  key: string;
  name: string;
  toHit: number;
  damage: string;
  type: string;
  mastery: string | null;
  masteryText: string | null;
  note: string | null;
  attackRoll: string;
  damageRoll: string | null;
  weaponId: string | null;
  properties: string | null;
  range: string;
  critMin: number;
};

export type CombatSheet = {
  shownLevel: number;
  rankLine: string;
  classKnown: boolean;
  maxHp: number;
  currentHp: number;
  tempHp: number;
  hitDice: string;
  hitDiceTotal: number;
  hitDiceLeft: number;
  proficiency: number;
  saves: SaveRow[];
  passivePerception: number;
  passiveDetail: string;
  ac: number;
  acDetail: string;
  speed: number;
  speedDetail: string;
  initiative: number;
  initiativeDetail: string;
  attacks: AttackRow[];
  features: { level: number; name: string; text: string; source: string }[];
  subclassName: string | null;
  subclassHomebrew: boolean;
  armorId: string;
  shieldOn: boolean;
  spells: SpellcastingCard | null;
  otherSpells: { name: string; text: string }[];
  size: string;
  sizeDetail: string;
  languages: string[];
  armorTraining: string;
  weaponTraining: string;
  tools: string[];
  feats: { name: string; text: string }[];
  abilityNotes: string[];
  play: PlayState;
  exhaustionNote: string;
  inspirationNote: string;
  gamingChoice: boolean;
  toolId: string | null;
  skillIds: string[];
  conditions: typeof CONDITIONS;
  weaponChoices: { id: string; name: string }[];
  armorChoices: { id: string; name: string }[];
  masteryLimit: number;
  expertiseLimit: number;
  fightingStyles: boolean;
  primalChoice: boolean;
  classWarning: string | null;
  remarkableAthlete: boolean;
  carryDetail: string;
  counters: FeatureCounter[];
  dead: boolean;
  masteryOpen: boolean;
  styleOpen: boolean;
  hitDieSides: number;
  conMod: number;
  backgroundId: string | null;
  classId: string | null;
  subclassId: string | null;
  quickActions: QuickActionGroup[];
  raging: boolean;
  critMin: number;
  focusSaveDc: number | null;
  vesselSaveDc: number | null;
  lightningResist: boolean;
  lightningNote: string | null;
  championBadges: boolean;
};

export function sheetIdentity(input: {
  rank: string | null;
  className: string | null;
  inducted: boolean;
  level: number;
  subclassName?: string | null;
}): { shownLevel: number; rankLine: string } {
  const named = classByName(input.className);
  const rank = (input.rank ?? "").trim() || "Recruit";
  const playing = Boolean(named) || input.inducted || input.level > 1;
  if (!playing) {
    return { shownLevel: 0, rankLine: `${rank} · Not yet inducted` };
  }
  const classLabel = named?.name ?? (input.className ?? "").trim();
  const subclass = named ? (subclassByName(named, input.subclassName)?.name ?? (input.subclassName ?? "").trim()) : "";
  const rankLine = [rank, classLabel, subclass].filter(Boolean).join(" · ");
  return {
    shownLevel: Math.min(20, Math.max(1, Math.floor(input.level) || 1)),
    rankLine: classLabel || subclass ? rankLine : rank === "Recruit" ? "Inducted" : rank,
  };
}

/** Shown whenever an inducted character, or anyone level 3 or higher, has no class. */
export function missingClassWarning(input: { className: string | null; inducted: boolean; level: number }): string | null {
  if (classByName(input.className)) return null;
  const level = Math.floor(input.level);
  if (!input.inducted && level < 3) return null;
  return "No class is set. The hit points on this sheet are the townsperson baseline, not a class hit die. A DM needs to record a class before you play these numbers.";
}

export function buildCombatSheet(input: CombatInput): CombatSheet {
  const identity = sheetIdentity(input);
  const def = classByName(input.className);
  const play = normalizePlay(input.play);
  const scores = input.scores;
  const conMod = abilityModifier(scores.constitution);
  const dexMod = abilityModifier(scores.dexterity);
  const wisMod = abilityModifier(scores.wisdom);
  const level = identity.shownLevel;
  const proficiency = proficiencyFor(level);
  const exhaustion = play.exhaustion;
  const penalty = exhaustion * 2;
  const feats = featIds(input);
  const tough = feats.some((feat) => isToughFeat(feat));
  const dwarf = (input.species ?? "").toLowerCase() === "dwarf";
  const brawler = feats.some((feat) => feat.toLowerCase() === "brawler" || feat.toLowerCase() === "tavern brawler");
  const warden = def?.id === "druid" && play.primalOrder === "warden";
  const style = fightingStyleOf(feats, play.fightingStyle);
  const classKnown = Boolean(def) && level >= 1;

  const maxHp = classKnown && def
    ? classMaxHp({ sides: def.hitDie, level, conMod, tough, dwarf })
    : townsfolkHp({
        constitution: scores.constitution,
        species: input.species,
        originFeat: input.originFeat,
        humanFeat: input.humanFeat,
        featNames: feats,
      });
  const hitDiceTotal = classKnown && def ? level : 0;
  const hitDiceLeft = play.hitDiceLeft == null ? hitDiceTotal : Math.min(hitDiceTotal, play.hitDiceLeft);
  const currentHp = play.currentHp == null ? maxHp : Math.min(maxHp, play.currentHp);

  const armor = chosenArmor(play);
  const shield = play.shield === true;
  const unarmored = !armor && def?.unarmored && !(def.unarmored === "monk" && shield) ? def.unarmored : null;
  const defense = style === "Defense";
  const acMath = armorClassParts({ dexMod, conMod, wisMod, armor, shield, unarmored, defense });
  const ac = acMath.total;
  const acDetail = acMath.detail;

  const walking = baseSpeed(input.species, input.speciesOption);
  const bonusSpeed = speedBonus(def, level, !armor && !shield);
  const armorSlow = armor?.strength != null && scores.strength < armor.strength ? 10 : 0;
  const speedMath = Math.max(0, walking.feet + bonusSpeed - exhaustion * 5 - armorSlow);
  const speed = speedMath;
  const speedBits = [`${walking.feet} ft ${walking.source}`];
  if (bonusSpeed) speedBits.push(`class +${bonusSpeed}`);
  if (armorSlow) speedBits.push("armor -10");
  if (exhaustion) speedBits.push(`exhaustion -${exhaustion * 5}`);
  const speedDetail = speedBits.join(". ");

  const alert = feats.some((feat) => feat.toLowerCase() === "alert");
  const initiativeParts = [`Dexterity ${formatModifier(dexMod)}`];
  let initiative = dexMod - penalty;
  if (alert && level >= 1) {
    initiative += proficiency;
    initiativeParts.push(`Alert ${formatModifier(proficiency)}`);
  }
  if (input.initiativeExtra) {
    initiative += input.initiativeExtra;
    initiativeParts.push(input.initiativeNote ?? `extra ${formatModifier(input.initiativeExtra)}`);
  }
  if (penalty) initiativeParts.push(`exhaustion ${formatModifier(-penalty)}`);
  const remarkable = Boolean(def && subclassByName(def, input.subclassName)?.id === "champion" && level >= 3);
  if (remarkable) initiativeParts.push("Advantage from Remarkable Athlete");
  const initiativeDetail = initiativeParts.join(". ");

  const trained = new Set(input.skillIds);
  for (const id of play.classSkills) trained.add(id);
  const expert = new Set(play.expertiseIds.filter((id) => trained.has(id)).slice(0, expertiseSlots(def, level)));
  const perceptionTrained = trained.has("perception");
  const perceptionExpert = expert.has("perception");
  const perception = wisMod + (perceptionTrained ? proficiency * (perceptionExpert ? 2 : 1) : 0) - penalty;
  const passiveDetail = `10 + Perception ${formatModifier(perception)}`;

  const saves = ABILITIES.map((ability) => {
    const proficient = Boolean(def && level >= 1 && def.saves.includes(ability));
    const modifier = abilityModifier(scores[ability]) + (proficient ? proficiency : 0) - penalty;
    return { id: ability, label: SAVE_LABEL[ability], modifier, proficient };
  });

  const subclass = def ? subclassByName(def, input.subclassName) : null;
  const champion = Boolean(subclass?.id === "champion" && level >= 3);
  const critMin = champion ? 19 : 20;
  const traits = traitLines({
    recordedFeatures: input.recordedFeatures,
    subclassFeatures: input.subclassFeatures,
    subclassSpells: input.subclassSpells,
    recordedSpells: input.recordedSpells,
  });
  const lightningArmor = hasLightningArmor(traits);

  const attacks = buildAttacks({
    def,
    level,
    scores,
    proficiency,
    penalty,
    play,
    recorded: input.recordedAttacks,
    brawler,
    warden,
    style,
    shield,
    spellMod: def?.spellAbility ? abilityModifier(scores[def.spellAbility]) : wisMod,
    critMin,
  });
  const features = [
    ...(def && level >= 1 ? classFeaturesAt(def, level).map((feature) => ({ ...feature, source: def.name })) : []),
    ...(def && level >= 3
      ? subclassFeaturesAt(def, input.subclassName, level).map((feature) => ({
          ...feature,
          source: subclass?.name ?? input.subclassName ?? "Subclass",
        }))
      : []),
  ];

  const spellMod = def?.spellAbility ? abilityModifier(scores[def.spellAbility]) : 0;
  const spells =
    def && level >= 1
      ? spellcastingCard({
          def,
          level,
          abilityMod: spellMod,
          proficiency,
          extraNames: [...(input.recordedSpells ?? []), ...play.grantedSpells, ...play.customSpells.map((spell) => spell.name)],
        })
      : null;
  if (spells) {
    spells.spells = spells.spells.map((spell) => {
      const custom = play.customSpells.find((row) => row.name.toLowerCase() === spell.name.toLowerCase());
      return custom ? { ...spell, level: custom.level, text: custom.text } : spell;
    });
  }
  const heldNames = [...(input.recordedSpells ?? []), ...play.grantedSpells, ...play.customSpells.map((spell) => spell.name)];
  const otherSpells = spells
    ? play.customSpells.map((spell) => ({ name: spell.name, text: spell.text }))
    : heldNames.map((name) => {
        const custom = play.customSpells.find((spell) => spell.name.toLowerCase() === name.trim().toLowerCase());
        const known = SPELLS.find((spell) => spell.name.toLowerCase() === name.trim().toLowerCase());
        return { name, text: custom?.text ?? known?.text ?? "Named on your card." };
      });

  return {
    shownLevel: level,
    rankLine: identity.rankLine,
    classKnown,
    maxHp,
    currentHp,
    tempHp: play.tempHp,
    hitDice: def && hitDiceTotal > 0 ? hitDieLabel(def.hitDie, hitDiceTotal) : "None",
    hitDiceTotal,
    hitDiceLeft,
    proficiency,
    saves,
    passivePerception: 10 + perception,
    passiveDetail,
    ac,
    acDetail,
    speed,
    speedDetail,
    initiative,
    initiativeDetail,
    attacks,
    features,
    subclassName: subclass?.name ?? input.subclassName ?? null,
    subclassHomebrew: Boolean(subclass?.homebrew),
    armorId: armor?.id ?? "none",
    shieldOn: shield,
    spells,
    otherSpells,
    size: creatureSize(input.species),
    sizeDetail: (input.species ?? "").toLowerCase() === "goliath" ? "Medium. You count as one size larger when you lift, push, or carry." : creatureSize(input.species),
    languages: originLanguageList(play.originLanguages, input.grantedLanguages),
    armorTraining: armorTrainingText(def, warden),
    weaponTraining: weaponTrainingText(def, brawler, warden),
    tools: toolList(input.toolId, input.grantedWeapons),
    feats: featCards(feats),
    abilityNotes: abilityNotes(input.backgroundBonus, scores),
    play,
    exhaustionNote: EXHAUSTION_TEXT,
    inspirationNote: INSPIRATION_TEXT,
    gamingChoice: gamingChoice(input.backgroundId),
    toolId: input.toolId,
    skillIds: [...trained],
    conditions: CONDITIONS,
    weaponChoices: weaponChoices(def, brawler, warden),
    armorChoices: armorChoices(def, warden),
    masteryLimit: def && level >= 1 ? masteryAt(def, level) : 0,
    expertiseLimit: expertiseSlots(def, level),
    fightingStyles: Boolean(def && level >= 1 && (def.id === "fighter" || (def.id === "paladin" && level >= 2) || (def.id === "ranger" && level >= 2))),
    primalChoice: def?.id === "druid" && level >= 1,
    classWarning: missingClassWarning({ className: input.className, inducted: input.inducted || level >= 3, level: input.level }),
    remarkableAthlete: remarkable,
    carryDetail: carryingCapacity(scores.strength, carrySize(input.species, (input.species ?? "").toLowerCase() === "goliath")).detail,
    counters: featureCounters(def?.id ?? null, level, play.featureUses, {
      subclassId: subclass?.id ?? null,
      proficiency,
      dexMod,
      species: input.species,
      speciesOption: input.speciesOption,
      feats,
      traits,
    }),
    dead: play.dead,
    masteryOpen: Boolean(def && level >= 1 && masteryAt(def, level) > 0 && play.masteryIds.length === 0),
    styleOpen: Boolean(def && level >= 1 && (def.id === "fighter" || (def.id === "paladin" && level >= 2) || (def.id === "ranger" && level >= 2)) && !style),
    hitDieSides: def?.hitDie ?? 0,
    conMod,
    backgroundId: input.backgroundId,
    classId: def?.id ?? null,
    subclassId: subclass?.id ?? null,
    raging: (play.featureUses.raging ?? 0) > 0,
    critMin,
    focusSaveDc: def?.id === "monk" && level >= 2 ? focusSaveDc(proficiency, wisMod) : null,
    vesselSaveDc: subclass?.id === "lightning_vessel" && level >= 3 ? vesselSaveDc(proficiency, conMod) : null,
    lightningResist: subclass?.id === "lightning_vessel" && level >= 3,
    lightningNote:
      subclass?.id === "lightning_vessel" && level >= 3
        ? lightningArmor
          ? `Lightning resistance. Armor of Lightning Resistance and Galvanic Heart: reduce incoming lightning by ${rageDamage(level)}d6 after resistance.`
          : "Lightning resistance from Galvanic Heart."
        : null,
    championBadges: champion,
    quickActions: buildQuickActions({
      classId: def?.id ?? null,
      subclassId: subclass?.id ?? null,
      level,
      proficiency,
      dexMod,
      wisMod,
      conMod,
      raging: (play.featureUses.raging ?? 0) > 0,
      whispersPick: play.whispersPick,
      recordedSpells: input.recordedSpells,
      traits,
      species: input.species,
      speciesOption: input.speciesOption,
      lightningArmor,
    }),
  };
}

function proficiencyFor(level: number): number {
  if (level < 1) return 2;
  const safe = Math.min(20, level);
  return 2 + Math.floor((safe - 1) / 4);
}

function featIds(input: CombatInput): string[] {
  const rows = [input.originFeat, input.humanFeat, ...(input.featNames ?? [])];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const feat of rows) {
    const text = (feat ?? "").trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

function fightingStyleOf(feats: string[], chosen: string | null): string | null {
  if (chosen && isFightingStyle(chosen)) return canonicalStyle(chosen);
  const found = feats.find((feat) => isFightingStyle(feat));
  return found ? canonicalStyle(found) : null;
}

function canonicalStyle(value: string): string {
  const key = value.trim().toLowerCase();
  const styles = FIGHTING_STYLES as readonly string[];
  return styles.find((style) => style.toLowerCase() === key) ?? value;
}

function chosenArmor(play: PlayState): ArmorDef | null {
  if (!play.armorId || play.armorId === "none") return null;
  return armorById(play.armorId);
}

function baseSpeed(species: string | null, option: string | null): { feet: number; source: string } {
  const id = (species ?? "").toLowerCase();
  const opt = (option ?? "").toLowerCase();
  if (id === "goliath") return { feet: 35, source: "goliath" };
  if (id === "elf" && opt.includes("wood")) return { feet: 35, source: "wood elf" };
  return { feet: 30, source: "walking" };
}

function creatureSize(species: string | null): string {
  const id = (species ?? "").toLowerCase();
  if (id === "gnome" || id === "halfling") return "Small";
  return "Medium";
}

function originLanguageList(picks: string[], granted: string[] | null): string[] {
  const chosen = (picks.length > 0 ? picks : (granted ?? [])).slice(0, 2);
  const rows = ["Common"];
  for (const id of chosen) {
    const label = languageLabel(id);
    if (label && !rows.some((row) => row.toLowerCase() === label.toLowerCase())) rows.push(label);
  }
  return rows;
}

function languageLabel(id: string): string {
  const known: Record<string, string> = {
    common: "Common",
    common_sign: "Common Sign Language",
    draconic: "Draconic",
    dwarvish: "Dwarvish",
    elvish: "Elvish",
    giant: "Giant",
    gnomish: "Gnomish",
    goblin: "Goblin",
    halfling: "Halfling",
    orc: "Orc",
  };
  return known[id] ?? id.replaceAll("_", " ");
}

function armorTrainingText(def: ClassDef | null, warden: boolean): string {
  if (!def) return "None until induction.";
  const rows = new Set(def.armor);
  if (warden) rows.add("medium");
  if (rows.size === 0) return "None. You fight unarmored.";
  const order = ["light", "medium", "heavy", "shields"] as const;
  return order
    .filter((item) => rows.has(item))
    .map((item) => (item === "shields" ? "shields" : `${item} armor`))
    .join(", ");
}

function weaponTrainingText(def: ClassDef | null, brawler: boolean, warden: boolean): string {
  if (!def) return brawler ? "Improvised weapons." : "None until induction.";
  let line = "Simple weapons";
  if (def.weapons === "martial" || warden) line = "Simple and martial weapons";
  else if (def.weapons === "finesse-or-light") line = "Simple weapons, and martial weapons that are finesse or light";
  else if (def.weapons === "monk") line = "Simple weapons, and martial weapons with the Light property";
  if (brawler) line = `${line}. Improvised weapons`;
  return line;
}

function toolList(toolId: string | null, weapons: string[] | null): string[] {
  const rows: string[] = [];
  if (toolId) rows.push(TOOL_LABELS[toolId] ?? toolId);
  for (const weapon of weapons ?? []) {
    const label = weapon === "improvised" ? "Improvised weapons" : weapon;
    if (!rows.includes(label)) rows.push(label);
  }
  return rows;
}

function featCards(feats: string[]): { name: string; text: string }[] {
  return feats.map((feat) => {
    const rule = featRule(feat);
    return { name: featLabel(feat) || feat, text: rule?.text ?? "Your card names this feat." };
  });
}

function abilityNotes(bonus: unknown, scores: AbilityScores): string[] {
  if (!bonus || typeof bonus !== "object") return [];
  const raw = bonus as Record<string, unknown>;
  const lines: string[] = [];
  for (const ability of ABILITIES) {
    const placed = typeof raw[ability] === "number" ? Math.floor(raw[ability] as number) : null;
    if (placed == null || placed < 0) continue;
    const raised = scores[ability] - 8 - placed;
    const parts: string[] = [];
    if (placed > 0) parts.push(`+${placed} from your past`);
    if (raised > 0) parts.push(`+${raised} raised since you enlisted`);
    if (parts.length === 0) continue;
    lines.push(`${SAVE_LABEL[ability]}: ${parts.join(", ")}. Score ${scores[ability]}.`);
  }
  return lines;
}

function gamingChoice(backgroundId: string | null): boolean {
  const background = backgroundById(backgroundId ?? "");
  if (!background) return false;
  return background.toolChoice === "gaming" || background.tools.every((tool) => (GAMING_SETS as readonly string[]).includes(tool));
}

function weaponChoices(def: ClassDef | null, brawler: boolean, warden: boolean): { id: string; name: string }[] {
  return WEAPONS.filter((weapon) => proficient(weapon, def, brawler, warden) || weapon.category === "unarmed").map((weapon) => ({
    id: weapon.id,
    name: weapon.name,
  }));
}

function armorChoices(def: ClassDef | null, warden: boolean): { id: string; name: string }[] {
  const trained = new Set(def?.armor ?? []);
  if (warden) trained.add("medium");
  const rows = [{ id: "none", name: "No armor" }];
  if (!def) return rows;
  for (const armor of ["padded", "leather", "studded", "hide", "chain_shirt", "scale_mail", "breastplate", "half_plate", "ring_mail", "chain_mail", "splint", "plate"]) {
    const card = armorById(armor);
    if (!card) continue;
    if (trained.has(card.weight) || def.unarmored) rows.push({ id: card.id, name: card.name });
  }
  if (def.unarmored) {
    return [{ id: "none", name: "Unarmored defense" }, ...rows.filter((row) => row.id !== "none" && trained.has(armorById(row.id)?.weight ?? "light"))];
  }
  return rows;
}

function proficient(weapon: WeaponDef, def: ClassDef | null, brawler: boolean, warden: boolean): boolean {
  if (weapon.category === "unarmed") return true;
  if (weapon.category === "improvised") return brawler;
  if (!def) return false;
  if (weapon.category === "simple") return true;
  if (weapon.category === "martial") {
    if (def.weapons === "martial" || warden) return true;
    if (def.weapons === "finesse-or-light" && (weapon.finesse || weapon.light)) return true;
    if (def.weapons === "monk" && weapon.light && !weapon.ranged) return true;
  }
  return false;
}

function defaultWeaponIds(): string[] {
  return ["unarmed"];
}

function buildAttacks(input: {
  def: ClassDef | null;
  level: number;
  scores: AbilityScores;
  proficiency: number;
  penalty: number;
  play: PlayState;
  recorded: string[] | null;
  brawler: boolean;
  warden: boolean;
  style: string | null;
  shield: boolean;
  spellMod: number;
  critMin: number;
}): AttackRow[] {
  const recorded = (input.recorded ?? []).map((name) => name.trim()).filter(Boolean);
  const fromRecorded = recorded
    .map((name) => {
      if (/wild shape/i.test(name)) return { weapon: null as WeaponDef | null, name, magic: 0, special: "wild" };
      if (/shillelagh/i.test(name)) return { weapon: weaponById("quarterstaff"), name, magic: magicBonusFromName(name), special: "shillelagh" };
      if (/flurry of blows/i.test(name)) return { weapon: weaponById("unarmed"), name, magic: 0, special: "flurry" };
      return { weapon: weaponFromName(name), name, magic: magicBonusFromName(name), special: "" };
    });
  const chosen = input.play.weaponIds.length > 0 ? input.play.weaponIds : [];
  const recordedSpecials = fromRecorded.filter((row) => row.special);
  const chosenRows = (chosen.length > 0 ? chosen : defaultWeaponIds()).map((id) => ({
    weapon: weaponById(id),
    name: weaponById(id)?.name ?? id,
    magic: 0,
    special: "",
  }));
  const base = chosen.length > 0
    ? [...recordedSpecials, ...chosenRows]
    : fromRecorded.length > 0
      ? fromRecorded
      : chosenRows;
  const mastery = new Set(input.play.masteryIds);
  const built = base.map((row, index) => attackRow({ ...input, row, mastery, index }));
  const custom = input.play.customAttacks.map((attack, index) => ({
    key: `custom-${index}`,
    name: attack.name,
    toHit: attack.toHit,
    damage: attack.damage,
    type: "",
    mastery: null,
    masteryText: null,
    note: "Custom attack",
    attackRoll: `1d20${attack.toHit >= 0 ? "+" : ""}${attack.toHit}`,
    damageRoll: null,
    weaponId: null,
    properties: null,
    range: attack.range || "5 ft",
    critMin: input.critMin,
  }));
  return [...built, ...custom];
}

function attackRow(input: {
  def: ClassDef | null;
  level: number;
  scores: AbilityScores;
  proficiency: number;
  penalty: number;
  brawler: boolean;
  warden: boolean;
  style: string | null;
  shield: boolean;
  spellMod: number;
  critMin: number;
  row: { weapon: WeaponDef | null; name: string; magic: number; special: string };
  mastery: Set<string>;
  index: number;
}): AttackRow {
  const { row } = input;
  if (row.special === "wild") {
    return {
      key: `wild-${input.index}`,
      name: row.name,
      toHit: 0,
      damage: "Beast form",
      type: "",
      mastery: null,
      masteryText: null,
      note: "Use the beast's attacks while you are shaped.",
      attackRoll: "1d20",
      damageRoll: null,
      weaponId: null,
      properties: null,
      range: "5 ft",
      critMin: input.critMin,
    };
  }
  if (!row.weapon) {
    return {
      key: `open-${input.index}`,
      name: row.name,
      toHit: abilityModifier(input.scores.strength) + input.proficiency - input.penalty + row.magic,
      damage: "See your DM",
      type: "",
      mastery: null,
      masteryText: null,
      note: "This weapon is not on the standard list.",
      attackRoll: checkRoll(abilityModifier(input.scores.strength) + input.proficiency - input.penalty + row.magic),
      damageRoll: null,
      weaponId: null,
      properties: null,
      range: "5 ft",
      critMin: input.critMin,
    };
  }
  const weapon = row.weapon;
  const monk = input.def?.id === "monk" && input.level >= 1;
  const ability = attackModifier(weapon, input.scores, monk, row.special === "shillelagh" ? input.spellMod : null);
  const trained = proficient(weapon, input.def, input.brawler, input.warden) || input.level < 1;
  let toHit = ability + (trained ? input.proficiency : 0) + row.magic - input.penalty;
  if (input.style === "Archery" && weapon.ranged) toHit += 2;
  let dice = weapon.dice;
  if (weapon.id === "unarmed") dice = unarmedDice(monk, input.level, input.brawler, weapon.dice);
  if (row.special === "shillelagh") dice = "1d8";
  let damageMod = ability + row.magic;
  if (weapon.id === "blowgun") damageMod = row.magic;
  const damage = formatDamage(dice, weapon.id === "blowgun" ? row.magic : damageMod);
  const twoHandDamage = weapon.versatile ? formatDamage(weapon.versatile, damageMod) : null;
  const mastered = Boolean(weapon.mastery && input.mastery.has(weapon.id) && input.level >= 1);
  const mastery = mastered && weapon.mastery ? MASTERY_TEXT[weapon.mastery] : null;
  const notes = [
    trained ? "" : "Not proficient. Proficiency bonus is left off.",
    input.def?.id === "rogue" && (weapon.finesse || weapon.ranged) ? `Sneak Attack +${sneakAttackDice(input.level)}d6 once a turn when it applies.` : "",
    twoHandDamage
      ? input.shield
        ? `One hand: ${damage}. A shield keeps this weapon in one hand.`
        : `One hand: ${damage}. Two hands: ${twoHandDamage}.`
      : "",
    row.special === "flurry" ? "Two unarmed strikes as a bonus action. Spend 1 Focus Point." : "",
    input.critMin <= 19 ? "Critical hit on 19 or 20." : "",
  ].filter(Boolean);
  return {
    key: `${weapon.id}-${input.index}`,
    name: row.name,
    toHit,
    damage,
    type: weapon.type,
    mastery: mastery?.name ?? null,
    masteryText: mastery?.text ?? null,
    note: notes.join(" ") || null,
    attackRoll: checkRoll(toHit),
    damageRoll: dice.includes("d") ? formatDamage(dice, weapon.id === "blowgun" ? 0 : damageMod).split(" ")[0] ?? null : null,
    weaponId: weapon.id,
    properties: weaponProperties(weapon) || null,
    range: weaponRange(weapon),
    critMin: input.critMin,
  };
}

function dieSides(dice: string): number {
  const match = dice.match(/d(\d+)/i);
  return match ? Number(match[1]) : 0;
}

function unarmedDice(monk: boolean, level: number, brawler: boolean, fallback: string): string {
  const options = [fallback];
  if (monk) options.push(monkDie(level));
  if (brawler) options.push("1d4");
  return options.reduce((best, dice) => (dieSides(dice) > dieSides(best) ? dice : best));
}

function attackModifier(weapon: WeaponDef, scores: AbilityScores, monk: boolean, spellMod: number | null): number {
  if (spellMod != null) return spellMod;
  const str = abilityModifier(scores.strength);
  const dex = abilityModifier(scores.dexterity);
  if (weapon.ranged) return dex;
  const monkWeapon = monk && !weapon.ranged && !weapon.heavy && !weapon.twoHanded && (weapon.category === "simple" || weapon.light || weapon.category === "unarmed");
  if (monkWeapon || weapon.finesse) return Math.max(str, dex);
  return str;
}

function formatDamage(dice: string, modifier: number): string {
  if (!dice.includes("d")) {
    const total = Number(dice) + modifier;
    return String(total);
  }
  if (modifier === 0) return dice;
  return modifier > 0 ? `${dice}+${modifier}` : `${dice}${modifier}`;
}

function checkRoll(modifier: number): string {
  if (modifier === 0) return "1d20";
  return modifier > 0 ? `1d20+${modifier}` : `1d20${modifier}`;
}

export function skillModifier(input: {
  abilityMod: number;
  trained: boolean;
  expert: boolean;
  proficiency: number;
  exhaustion: number;
}): number {
  const bonus = input.trained ? input.proficiency * (input.expert ? 2 : 1) : 0;
  return input.abilityMod + bonus - input.exhaustion * 2;
}

export function speciesDisplay(species: string | null): string {
  return speciesLabel(species);
}

export { skillLabel };
