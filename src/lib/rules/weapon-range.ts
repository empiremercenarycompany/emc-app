import type { WeaponDef } from "./weapons";

const RANGES: Record<string, string> = {
  dagger: "20/60",
  handaxe: "20/60",
  javelin: "30/120",
  light_hammer: "20/60",
  spear: "20/60",
  dart: "20/60",
  light_crossbow: "80/320",
  shortbow: "80/320",
  sling: "30/120",
  hand_crossbow: "30/120",
  heavy_crossbow: "100/400",
  longbow: "150/600",
  musket: "40/120",
  pistol: "30/90",
  blowgun: "25/100",
};

/** Reach or range shown on an attack row. */
export function weaponRange(weapon: WeaponDef | null | undefined): string {
  if (!weapon) return "5 ft";
  if (weapon.ranged || weapon.thrown) return RANGES[weapon.id] ?? "Thrown";
  return "5 ft";
}
