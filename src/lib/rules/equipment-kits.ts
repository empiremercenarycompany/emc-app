/**
 * Starting equipment from SRD 5.2.
 * Fighter: choose A, B, or C. Soldier: choose A or B.
 * A gaming set in the soldier package uses the set the character already chose.
 */

export type FighterKitId = "a" | "b" | "c";
export type SoldierKitId = "a" | "b";

export type EquipmentPackage = {
  id: string;
  label: string;
  detail: string;
  armorId: string | null;
  weaponIds: string[];
  gear: string[];
  gp: number;
};

export const FIGHTER_KITS: EquipmentPackage[] = [
  {
    id: "a",
    label: "A. Chain mail",
    detail: "Chain mail, greatsword, flail, 8 javelins, dungeoneer's pack, and 4 GP.",
    armorId: "chain_mail",
    weaponIds: ["greatsword", "flail", "javelin", "unarmed"],
    gear: ["Chain mail", "Greatsword", "Flail", "8 javelins", "Dungeoneer's pack"],
    gp: 4,
  },
  {
    id: "b",
    label: "B. Studded leather",
    detail: "Studded leather armor, scimitar, shortsword, longbow, 20 arrows, quiver, dungeoneer's pack, and 11 GP.",
    armorId: "studded",
    weaponIds: ["scimitar", "shortsword", "longbow", "unarmed"],
    gear: ["Studded leather armor", "Scimitar", "Shortsword", "Longbow", "20 arrows", "Quiver", "Dungeoneer's pack"],
    gp: 11,
  },
  {
    id: "c",
    label: "C. 155 GP",
    detail: "155 GP and no packaged gear. Armor and weapons stay empty until you buy them.",
    armorId: "none",
    weaponIds: ["unarmed"],
    gear: [],
    gp: 155,
  },
];

export function soldierKits(gamingSetLabel: string): EquipmentPackage[] {
  const game = gamingSetLabel.trim() || "Gaming set";
  return [
    {
      id: "a",
      label: "A. Soldier's kit",
      detail: `Spear, shortbow, 20 arrows, ${game}, healer's kit, quiver, traveler's clothes, and 14 GP.`,
      armorId: null,
      weaponIds: ["spear", "shortbow"],
      gear: ["Spear", "Shortbow", "20 arrows", game, "Healer's kit", "Quiver", "Traveler's clothes"],
      gp: 14,
    },
    {
      id: "b",
      label: "B. 50 GP",
      detail: "50 GP instead of the soldier's kit.",
      armorId: null,
      weaponIds: [],
      gear: [],
      gp: 50,
    },
  ];
}

export function packageById(rows: EquipmentPackage[], id: string | null | undefined): EquipmentPackage | null {
  if (!id) return null;
  return rows.find((row) => row.id === id) ?? null;
}
