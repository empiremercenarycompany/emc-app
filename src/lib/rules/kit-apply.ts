import { FIGHTER_KITS, packageById, soldierKits, type EquipmentPackage } from "./equipment-kits";
import type { PlayState } from "./play-state";

function uniqueGear(rows: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const row of rows) {
    const text = row.trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= 40) break;
  }
  return out;
}

function withoutKitItems(gear: string[], kit: EquipmentPackage | null): string[] {
  if (!kit) return gear;
  const drop = new Set(kit.gear.map((item) => item.toLowerCase()));
  return gear.filter((item) => !drop.has(item.toLowerCase()));
}

function goldAlreadyGranted(play: PlayState): boolean {
  return play.kitGoldGranted || Boolean(play.fighterKit || play.soldierKit);
}

/** True when applying this kit would replace a previous kit or sit on top of notes already written. */
export function kitPickNeedsConfirm(play: PlayState, kind: "fighter" | "soldier", id: string): boolean {
  if (kind === "fighter" && play.fighterKit && play.fighterKit !== id) return true;
  if (kind === "soldier" && play.soldierKit && play.soldierKit !== id) return true;
  if (play.gear.length > 0 && !(kind === "fighter" ? play.fighterKit : play.soldierKit)) return true;
  return false;
}

export function applyFighterKit(play: PlayState, id: string): PlayState | null {
  const kit = packageById(FIGHTER_KITS, id);
  if (!kit || (id !== "a" && id !== "b" && id !== "c")) return null;
  const previous = packageById(FIGHTER_KITS, play.fighterKit);
  const kept = withoutKitItems(play.gear, previous);
  const weapons = Array.from(new Set([...kit.weaponIds, ...play.weaponIds.filter((weapon) => !(previous?.weaponIds ?? []).includes(weapon))]));
  const grantGold = !goldAlreadyGranted(play);
  return {
    ...play,
    fighterKit: id,
    armorId: kit.armorId,
    shield: false,
    weaponIds: weapons.length > 0 ? weapons : ["unarmed"],
    gear: uniqueGear([...kept, ...kit.gear]),
    gp: grantGold ? Math.min(99999, play.gp + kit.gp) : play.gp,
    kitGoldGranted: true,
  };
}

export function applySoldierKit(play: PlayState, id: string, gamingLabel: string): PlayState | null {
  const kits = soldierKits(gamingLabel);
  const kit = packageById(kits, id);
  if (!kit || (id !== "a" && id !== "b")) return null;
  const previous = packageById(kits, play.soldierKit);
  const kept = withoutKitItems(play.gear, previous);
  const weapons = Array.from(new Set([...play.weaponIds, ...kit.weaponIds]));
  const grantGold = !goldAlreadyGranted(play);
  return {
    ...play,
    soldierKit: id,
    weaponIds: weapons.length > 0 ? weapons : play.weaponIds,
    gear: uniqueGear([...kept, ...kit.gear]),
    gp: grantGold ? Math.min(99999, play.gp + kit.gp) : play.gp,
    kitGoldGranted: true,
  };
}
