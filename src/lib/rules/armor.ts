/**
 * Armor, speed, and initiative for the sheet. SRD 5.2 (2024 rules).
 * Wording is the Company's short form.
 */

export type ArmorWeight = "light" | "medium" | "heavy";

export type ArmorDef = {
  id: string;
  name: string;
  weight: ArmorWeight;
  base: number;
  dexCap: number | null;
  stealth: boolean;
  strength: number | null;
};

export const ARMORS: ArmorDef[] = [
  { id: "padded", name: "Padded armor", weight: "light", base: 11, dexCap: null, stealth: true, strength: null },
  { id: "leather", name: "Leather armor", weight: "light", base: 11, dexCap: null, stealth: false, strength: null },
  { id: "studded", name: "Studded leather", weight: "light", base: 12, dexCap: null, stealth: false, strength: null },
  { id: "hide", name: "Hide armor", weight: "medium", base: 12, dexCap: 2, stealth: false, strength: null },
  { id: "chain_shirt", name: "Chain shirt", weight: "medium", base: 13, dexCap: 2, stealth: false, strength: null },
  { id: "scale_mail", name: "Scale mail", weight: "medium", base: 14, dexCap: 2, stealth: true, strength: null },
  { id: "breastplate", name: "Breastplate", weight: "medium", base: 14, dexCap: 2, stealth: false, strength: null },
  { id: "half_plate", name: "Half plate", weight: "medium", base: 15, dexCap: 2, stealth: true, strength: null },
  { id: "ring_mail", name: "Ring mail", weight: "heavy", base: 14, dexCap: 0, stealth: true, strength: null },
  { id: "chain_mail", name: "Chain mail", weight: "heavy", base: 16, dexCap: 0, stealth: true, strength: 13 },
  { id: "splint", name: "Splint armor", weight: "heavy", base: 17, dexCap: 0, stealth: true, strength: 15 },
  { id: "plate", name: "Plate armor", weight: "heavy", base: 18, dexCap: 0, stealth: true, strength: 15 },
];

export function armorById(id: string | null | undefined): ArmorDef | null {
  if (!id || id === "none") return null;
  return ARMORS.find((row) => row.id === id) ?? null;
}

export function armorClassParts(input: {
  dexMod: number;
  conMod: number;
  wisMod: number;
  armor: ArmorDef | null;
  shield: boolean;
  unarmored: "barbarian" | "monk" | null;
  defense: boolean;
}): { total: number; detail: string } {
  const shield = input.shield ? 2 : 0;
  const defense = input.defense && input.armor ? 1 : 0;
  if (!input.armor && input.unarmored === "barbarian") {
    const total = 10 + input.dexMod + input.conMod + shield;
    return { total, detail: `10 + Dexterity ${signed(input.dexMod)} + Constitution ${signed(input.conMod)}${shield ? " + shield 2" : ""}` };
  }
  if (!input.armor && input.unarmored === "monk") {
    const total = 10 + input.dexMod + input.wisMod + shield;
    return { total, detail: `10 + Dexterity ${signed(input.dexMod)} + Wisdom ${signed(input.wisMod)}${shield ? " + shield 2" : ""}` };
  }
  if (!input.armor) {
    const total = 10 + input.dexMod + shield;
    return { total, detail: `10 + Dexterity ${signed(input.dexMod)}${shield ? " + shield 2" : ""}. No armor.` };
  }
  const dex = input.armor.dexCap == null ? input.dexMod : input.armor.dexCap === 0 ? 0 : Math.min(input.dexMod, input.armor.dexCap);
  const total = input.armor.base + dex + shield + defense;
  const dexNote = input.armor.dexCap == null ? `Dexterity ${signed(dex)}` : input.armor.dexCap === 0 ? "no Dexterity" : `Dexterity ${signed(dex)} (max ${input.armor.dexCap})`;
  const extras = [
    shield ? "shield +2" : "",
    defense ? "Defense +1" : "",
    input.armor.strength ? `needs Strength ${input.armor.strength}` : "",
    input.armor.stealth ? "noisy" : "",
  ].filter(Boolean);
  return {
    total,
    detail: `${input.armor.name} ${input.armor.base} + ${dexNote}${extras.length ? `. ${extras.join(". ")}` : ""}`,
  };
}

function signed(value: number): string {
  return value >= 0 ? `+${value}` : String(value);
}
