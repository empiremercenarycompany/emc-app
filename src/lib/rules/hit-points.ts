import { preInductionHp } from "./checkin";
import { isToughFeat } from "./pending-names";

/** Average rounded up: d6 is 4, d8 is 5, d10 is 6, d12 is 7. */
export function hitDieFixed(sides: number): number {
  return Math.floor(sides / 2) + 1;
}

export function levelHitPoints(input: { sides: number; conMod: number; levelIndex: number }): number {
  const gain = input.levelIndex === 0 ? input.sides : hitDieFixed(input.sides);
  return Math.max(1, gain + input.conMod);
}

/**
 * Max HP for a classed character. Each level adds at least 1.
 * Tough and Dwarven Toughness add once per level, the 2024 amounts.
 * Level 0 and a character with no class stay on the townsperson rule.
 */
export function classMaxHp(input: {
  sides: number;
  level: number;
  conMod: number;
  tough: boolean;
  dwarf: boolean;
}): number {
  const level = Math.min(20, Math.max(1, Math.floor(input.level)));
  let total = 0;
  for (let index = 0; index < level; index += 1) {
    total += levelHitPoints({ sides: input.sides, conMod: input.conMod, levelIndex: index });
  }
  if (input.tough) total += 2 * level;
  if (input.dwarf) total += level;
  return total;
}

export function hitDieLabel(sides: number, level: number): string {
  const safe = Math.max(0, Math.floor(level));
  if (safe < 1) return "None";
  return `${safe}d${sides}`;
}

export function townsfolkHp(input: {
  constitution: number;
  species: string | null;
  originFeat?: string | null;
  humanFeat?: string | null;
  featNames?: string[] | null;
}): number {
  const extraTough = (input.featNames ?? []).some((feat) => isToughFeat(feat));
  return preInductionHp({
    constitution: input.constitution,
    species: input.species,
    originWord: extraTough ? "Tough" : null,
    originFeat: input.originFeat,
    humanFeat: input.humanFeat,
  });
}
