/** Final sign-up lines. Names stay in the species table. No rules text. */
export const SPECIES_BLURB: Record<string, string> = {
  human:
    "Humans are a prolific people found in every trade and corner of the Empire; they are known for curiosity, ambition, and a habit of crossing paths with other folk.",
  dwarf:
    "Dwarves are a sturdy mountain people who live for legacy, building works and names meant to outlast them; they mine gold like no one else, not to hoard it but to bargain with, because gold gets dwarves what they want.",
  elf:
    "Elves are a long-lived people who prize propriety and custom; in the Empire, High Elves are often found in government and records, Wood Elves often steward farms, timber, and hunting, and Drow often lead markets, workshops, and merchant collectives.",
  gnome:
    "Gnomes, half halfling and half elf, are tinkerers at heart, the blue-collar tradesfolk of artifice and clockwork, who care about what works and not what's grand.",
  goliath:
    "Goliaths are a tall people of giant blood, able to haul great weights, and many travel as tight-knit family caravans; some settle in cities as laborers, artisans, and smiths, and the Alchemists look down on them.",
  halfling:
    "Halflings are rural folk who split from other humans long ago in small, insular places, from tidy idyllic villages to moonshine-running hill clans; they grew small, stealthy and self-sufficient, and because their tight-knit towns share far more than the wider world does, outsiders call them thieves.",
  orc:
    "Orcs are a strong, fierce people; many serve as marines on Alchemist ships, where most Alchemists treat them very poorly, and after that service they settle where they like, some as guards or hands, and some as scholars, scribes, or artisans.",
  dragonborn:
    "Dragonborn are half-dragons with an elemental core that gives them a dragon's breath; some are born into proud noble houses and knightly orders founded by a dragon, while others are lowborn and make their own way.",
  aasimar:
    "Seraphs are a rare people with a faintly radiant, otherworldly look; the Alchemists look down on them, and many make their own way in the Empire rather than rise in Alchemist service.",
  tiefling:
    "Inferni, each one an Infernus, are a rare people with an otherworldly look and eyes that catch and throw back the light; the Alchemists look down on them, and many make their own way in the Empire rather than rise in Alchemist service.",
};

export function speciesBlurb(id: string): string {
  return SPECIES_BLURB[id] ?? "A people the Company can play.";
}

/** Used when the species table has not loaded, so the papers can still be read. Huber stays off this list. */
export const SPECIES_FALLBACK = [
  { id: "human", name: "Human" },
  { id: "dwarf", name: "Dwarf" },
  { id: "elf", name: "Elf" },
  { id: "gnome", name: "Gnome" },
  { id: "goliath", name: "Goliath" },
  { id: "halfling", name: "Halfling" },
  { id: "orc", name: "Orc" },
  { id: "dragonborn", name: "Dragonborn" },
  { id: "aasimar", name: "Seraph" },
  { id: "tiefling", name: "Inferni" },
] as const;

const SIGNUP_SPECIES_IDS = new Set<string>(SPECIES_FALLBACK.map((row) => row.id));

export function isSignupSpecies(id: string | null | undefined): boolean {
  return SIGNUP_SPECIES_IDS.has(id ?? "");
}

/** The recruitment papers show this slate and nothing else. */
export function signupSpecies<T extends { id: string }>(rows: readonly T[]): T[] {
  return rows.filter((row) => isSignupSpecies(row.id));
}
