import { INFERNI_EYES, TRAIT_LABELS } from "@/lib/rules/pending-names";

/**
 * Species traits for a Level 0 character, in our own words.
 * A trait the 2024 rules unlock at level 3 or 5 stays gated until that level.
 * Lineage, ancestry, and edge choices are stored ids. Their labels are here.
 */

export type SpeciesTrait = {
  id: string;
  name: string;
  text: string;
  minLevel: number;
};

export type SpeciesOption = {
  id: string;
  label: string;
  /** Level 0 line for this choice. */
  text: string;
};

export type SpeciesOptionGroup = {
  prompt: string;
  options: readonly SpeciesOption[];
};

const SEE_DARK = "You can see in darkness out to a good stone's throw.";

const SPECIES_OPTIONS: Record<string, SpeciesOptionGroup> = {
  elf: {
    prompt: "Choose a lineage.",
    options: [
      { id: "drow", label: "Drow", text: "Glowing skin-motes. You also see farther in the dark than other elves." },
      { id: "high", label: "High", text: "Deft hand-tricks." },
      { id: "wood", label: "Wood", text: "A green thumb." },
    ],
  },
  gnome: {
    prompt: "Choose a lineage.",
    options: [
      { id: "forest", label: "Forest", text: "You can throw your voice and mimic sounds, and you can read animal calls." },
      { id: "rock", label: "Rock", text: "You do quick-fix handwork, small practical tricks, and hand-built gadgets." },
    ],
  },
  goliath: {
    prompt: "Choose an ancestry.",
    options: [
      { id: "cloud", label: "Cloud", text: "A few times a day, you can step through open air a short way." },
      { id: "fire", label: "Fire", text: "A few times a day, a hit you land flares with heat." },
      { id: "frost", label: "Frost", text: "A few times a day, a hit you land leaves a biting cold that slows them." },
      { id: "hill", label: "Hill", text: "A few times a day, a hit you land can knock someone off their feet." },
      { id: "stone", label: "Stone", text: "A few times a day, you can shrug off part of a blow." },
      { id: "storm", label: "Storm", text: "A few times a day, when you are hit, a crack of sound answers back." },
    ],
  },
  dragonborn: {
    prompt: "Choose an ancestry.",
    options: [
      { id: "acid", label: "Acid", text: "Your breath and your hide both run to acid." },
      { id: "cold", label: "Cold", text: "Your breath and your hide both run to cold." },
      { id: "fire", label: "Fire", text: "Your breath and your hide both run to fire." },
      { id: "lightning", label: "Lightning", text: "Your breath and your hide both run to lightning." },
      { id: "poison", label: "Poison", text: "Your breath and your hide both run to poison." },
    ],
  },
  tiefling: {
    prompt: "Choose an edge.",
    options: [
      { id: "flare", label: "Flare", text: "A spat flammable secretion." },
      { id: "venom", label: "Venom", text: "A spat venomous secretion." },
      { id: "numb", label: "Numb", text: "A numbing touch." },
    ],
  },
};

const GATED: Record<string, SpeciesTrait[]> = {
  elf: [
    { id: "elven_lineage_l3", name: "Elven Lineage", text: "", minLevel: 3 },
    { id: "elven_lineage_l5", name: "Elven Lineage", text: "", minLevel: 5 },
  ],
  goliath: [
    {
      id: "large_form",
      name: "Large Form",
      text: "You can swell to a larger size for a short time.",
      minLevel: 5,
    },
  ],
  dragonborn: [
    {
      id: "draconic_flight",
      name: "Draconic Flight",
      text: "You can take to the air for a short stretch.",
      minLevel: 5,
    },
  ],
  tiefling: [
    {
      id: "inherited_edge_l3",
      name: TRAIT_LABELS.inheritedEdge,
      text: "The same edge reaches harder and farther.",
      minLevel: 3,
    },
    {
      id: "inherited_edge_l5",
      name: TRAIT_LABELS.inheritedEdge,
      text: "The same edge reaches harder and farther still.",
      minLevel: 5,
    },
  ],
  aasimar: [
    {
      id: "full_body_surge",
      name: TRAIT_LABELS.fullBodySurge,
      text: "For about a minute, your body surges. Muscles flood with strength for great bounding leaps that carry you through the air. Or heat pours off you and your skin blazes bright, scorching whoever is close. Or your face goes ashen and terrible, and nearby foes falter in fear.",
      minLevel: 3,
    },
  ],
};

const ELF_LATER: Record<string, { at3: string; at5: string }> = {
  drow: { at3: "Clinging glow-dust.", at5: "An exhaled dark haze." },
  high: { at3: "A sense that tastes charged objects and stored energy.", at5: "A burst-step." },
  wood: { at3: "Deep-stride stamina.", at5: "Scent-masking woodcraft." },
};

function baseTraits(speciesId: string): SpeciesTrait[] {
  switch (speciesId) {
    case "human":
      return [
        { id: "resourceful", name: "Resourceful", text: "You gain Heroic Inspiration whenever you finish a long rest.", minLevel: 1 },
        { id: "skillful", name: "Skillful", text: "You gain proficiency in one skill of your choice.", minLevel: 1 },
        { id: "versatile", name: "Versatile", text: "You gain an Origin feat of your choice. Humans pick from the Company's origin list.", minLevel: 1 },
      ];
    case "dwarf":
      return [
        { id: "darkvision", name: "Darkvision", text: SEE_DARK, minLevel: 1 },
        { id: "dwarven_resilience", name: "Dwarven Resilience", text: "Poison has a hard time with you, and you shake it off more easily than most.", minLevel: 1 },
        { id: "dwarven_toughness", name: "Dwarven Toughness", text: "You start able to take one more hit.", minLevel: 1 },
        { id: "stonecunning", name: "Stonecunning", text: "A few times a day, you can take a moment and feel the stone around you, out to a short distance, for about ten minutes.", minLevel: 1 },
      ];
    case "elf":
      return [
        { id: "darkvision", name: "Darkvision", text: SEE_DARK, minLevel: 1 },
        { id: "elven_lineage", name: "Elven Lineage", text: "You take after one elven line.", minLevel: 1 },
        { id: "fey_ancestry", name: "Fey Ancestry", text: "Charms have a hard time sticking to you.", minLevel: 1 },
        { id: "keen_senses", name: "Keen Senses", text: "You are trained in Insight, Perception, or Survival. Pick one.", minLevel: 1 },
        { id: "trance", name: "Trance", text: "You rest in four hours of a still trance, and nothing can force you to sleep.", minLevel: 1 },
      ];
    case "gnome":
      return [
        { id: "darkvision", name: "Darkvision", text: SEE_DARK, minLevel: 1 },
        { id: "gnomish_cunning", name: "Gnomish Cunning", text: "Tricks that test your mind, your judgment, or your nerve have a harder time landing.", minLevel: 1 },
        { id: "gnomish_lineage", name: "Gnomish Lineage", text: "You take after one gnome line.", minLevel: 1 },
      ];
    case "goliath":
      return [
        { id: "giant_ancestry", name: "Giant Ancestry", text: "You carry one giant's gift.", minLevel: 1 },
        { id: "powerful_build", name: "Powerful Build", text: "You count as a size larger when you lift, push, or carry.", minLevel: 1 },
      ];
    case "halfling":
      return [
        { id: "brave", name: "Brave", text: "You keep your head when others freeze.", minLevel: 1 },
        { id: "halfling_nimbleness", name: "Halfling Nimbleness", text: "You slip through the space of anyone bigger than you.", minLevel: 1 },
        { id: "luck", name: "Luck", text: "A rolled 1 does not have to stand. You may roll that die again.", minLevel: 1 },
        { id: "naturally_stealthy", name: "Naturally Stealthy", text: "Someone bigger than you is enough cover to try to hide.", minLevel: 1 },
      ];
    case "orc":
      return [
        { id: "adrenaline_rush", name: "Adrenaline Rush", text: "A few times a day, you can surge forward and shake off some of the hurt.", minLevel: 1 },
        { id: "darkvision", name: "Darkvision", text: SEE_DARK, minLevel: 1 },
        { id: "relentless_endurance", name: "Relentless Endurance", text: "Once a day, when a blow would drop you, you stay on your feet.", minLevel: 1 },
      ];
    case "dragonborn":
      return [
        { id: "draconic_ancestry", name: "Draconic Ancestry", text: "You carry one element in your breath and your hide.", minLevel: 1 },
        { id: "breath_weapon", name: "Breath Weapon", text: "You can breathe a blast of that element, and it grows as you do.", minLevel: 1 },
        { id: "damage_resistance", name: "Damage Resistance", text: "You shrug off the same element.", minLevel: 1 },
        { id: "darkvision", name: "Darkvision", text: SEE_DARK, minLevel: 1 },
      ];
    case "tiefling":
      return [
        { id: "darkvision", name: "Darkvision", text: SEE_DARK, minLevel: 1 },
        {
          id: "inherited_edge",
          name: TRAIT_LABELS.inheritedEdge,
          text: "You were born with one edge: a spat flammable secretion, a spat venomous secretion, or a numbing touch.",
          minLevel: 1,
        },
        {
          id: "otherworldly_presence",
          name: "Otherworldly Presence",
          text: `A booming voice and ${INFERNI_EYES}.`,
          minLevel: 1,
        },
      ];
    case "aasimar":
      return [
        {
          id: "steady_blood",
          name: TRAIT_LABELS.steadyBlood,
          text: "Your blood runs steady. Searing light and wasting chill both have a harder time with you.",
          minLevel: 1,
        },
        { id: "darkvision", name: "Darkvision", text: SEE_DARK, minLevel: 1 },
        { id: "healing_hands", name: "Healing Hands", text: "Your hands run warm and speed natural healing. You can do this once a day.", minLevel: 1 },
        { id: "light_bearer", name: "Light Bearer", text: "Your skin can glow on command.", minLevel: 1 },
      ];
    default:
      return [];
  }
}

export function speciesOptionGroup(speciesId: string | null | undefined): SpeciesOptionGroup | null {
  if (!speciesId) return null;
  return SPECIES_OPTIONS[speciesId] ?? null;
}

export function speciesOptionById(speciesId: string | null | undefined, optionId: string | null | undefined): SpeciesOption | null {
  const group = speciesOptionGroup(speciesId);
  if (!group || !optionId) return null;
  return group.options.find((option) => option.id === optionId) ?? null;
}

function withChoice(trait: SpeciesTrait, speciesId: string, optionId: string | null | undefined): SpeciesTrait {
  const option = speciesOptionById(speciesId, optionId);
  if (!option) return trait;
  if (trait.id === "elven_lineage" || trait.id === "gnomish_lineage" || trait.id === "giant_ancestry" || trait.id === "draconic_ancestry" || trait.id === "inherited_edge") {
    return {
      ...trait,
      name: `${trait.name} (${option.label})`,
      text: `${trait.text} ${option.text}`,
    };
  }
  if ((trait.id === "breath_weapon" || trait.id === "damage_resistance") && speciesId === "dragonborn") {
    return { ...trait, text: `${trait.text} ${option.text}` };
  }
  return trait;
}

function gatedFor(speciesId: string, optionId: string | null | undefined): SpeciesTrait[] {
  const rows = (GATED[speciesId] ?? []).map((trait) => ({ ...trait }));
  if (speciesId !== "elf") return rows;
  const later = optionId ? ELF_LATER[optionId] : undefined;
  return rows.map((trait) => {
    if (!later) return { ...trait, text: "The rest of that line waits." };
    if (trait.minLevel === 3) return { ...trait, name: `${trait.name} (${speciesOptionById("elf", optionId)?.label ?? ""})`.trim(), text: later.at3 };
    return { ...trait, name: `${trait.name} (${speciesOptionById("elf", optionId)?.label ?? ""})`.trim(), text: later.at5 };
  });
}

/** Traits the character has at this level. Level 1 is the Level 0 recruit. */
export function speciesTraitsAt(
  speciesId: string | null | undefined,
  level: number,
  optionId?: string | null,
): SpeciesTrait[] {
  if (!speciesId) return [];
  const safe = Number.isFinite(level) ? level : 1;
  const current = baseTraits(speciesId)
    .map((trait) => withChoice(trait, speciesId, optionId))
    .filter((trait) => trait.minLevel <= safe);
  const later = gatedFor(speciesId, optionId).filter((trait) => trait.minLevel <= safe);
  return [...current, ...later];
}

export function level0SpeciesTraits(speciesId: string | null | undefined, optionId?: string | null): SpeciesTrait[] {
  return speciesTraitsAt(speciesId, 1, optionId);
}

export function gatedSpeciesTraits(
  speciesId: string | null | undefined,
  level: number,
  optionId?: string | null,
): SpeciesTrait[] {
  if (!speciesId) return [];
  const safe = Number.isFinite(level) ? level : 1;
  return gatedFor(speciesId, optionId).filter((trait) => trait.minLevel > safe);
}

export function level0SpeciesTraitLine(speciesId: string | null | undefined, optionId?: string | null): string {
  return level0SpeciesTraits(speciesId, optionId)
    .map((trait) => trait.name)
    .join(", ");
}

export function speciesTraitPlayerText(speciesId: string | null | undefined, optionId?: string | null, level = 1): string {
  const owned = speciesTraitsAt(speciesId, level, optionId).map((trait) => `${trait.name}. ${trait.text}`);
  const waiting = gatedSpeciesTraits(speciesId, level, optionId).map((trait) => `At level ${trait.minLevel}: ${trait.name}`);
  return [...owned, ...waiting].join("\n");
}
