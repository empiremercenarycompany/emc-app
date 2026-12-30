/** Locked downtime stakes. A plain d20, or an automatic success at 5. */

export const DOWNTIME_STAKES = [1, 2, 3, 4, 5] as const;

export type DowntimeTier = {
  id: string;
  name: string;
  successesRequired: number;
};

export const LOCKED_DOWNTIME_TIERS: DowntimeTier[] = [
  { id: "language_or_tool", name: "Language or tool", successesRequired: 4 },
  { id: "weapon_proficiency", name: "One weapon proficiency", successesRequired: 6 },
  { id: "martial_weapons", name: "Martial weapons", successesRequired: 8 },
  { id: "skill_proficiency", name: "Skill proficiency", successesRequired: 8 },
  { id: "armor_training", name: "Armor training", successesRequired: 8 },
];

export function downtimeDc(stake: number): number | null {
  if (stake === 5) return null;
  if (stake === 1) return 20;
  if (stake === 2) return 15;
  if (stake === 3) return 10;
  if (stake === 4) return 5;
  return null;
}

export function downtimeSucceeds(stake: number, roll: number | null): boolean {
  if (stake === 5) return true;
  const dc = downtimeDc(stake);
  return dc != null && roll != null && roll >= dc;
}

export function downtimeAvailable(balance: number, reserved: number): number {
  return Math.max(0, balance - reserved);
}
