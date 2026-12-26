/**
 * Custom traits recorded on the sheet. Player-visible wording only.
 */

export const ACHILLES_HEEL_PLAYER_TEXT =
  "Achilles' Heel. Part of your vampire blood. What it is stays hidden until you discover it.";

export const BLOOD_TEMPERED_TEXT =
  "Reaction, once per short rest. When an attack hits you, you can halve the damage. On a critical hit of 19 or 20, you gain temporary hit points equal to your proficiency bonus plus your Constitution modifier.";

export function traitLines(input: {
  recordedFeatures?: string[] | null;
  subclassFeatures?: string | null;
  subclassSpells?: string | null;
  gear?: string[] | null;
  recordedSpells?: string[] | null;
}): string[] {
  const rows = [
    ...(input.recordedFeatures ?? []),
    ...(input.recordedSpells ?? []),
    input.subclassFeatures ?? "",
    input.subclassSpells ?? "",
  ];
  return rows.map((line) => line.trim()).filter(Boolean);
}

export function mentionsTrait(lines: string[], pattern: RegExp): boolean {
  return lines.some((line) => pattern.test(line));
}

export function hasHexSpell(spells: string[] | null | undefined): boolean {
  return (spells ?? []).some((spell) => spell.trim().toLowerCase() === "hex" || /\bhex\b/i.test(spell));
}

export function hasLightningArmor(lines: string[]): boolean {
  return mentionsTrait(lines, /armor of lightning resistance|lightning resistance/i);
}
