/** Table card stored on characters.play. Numbers are clamped. Unknown keys are dropped. */

import { CONDITIONS } from "./feat-rules";
import { GAMING_SETS } from "./backgrounds";

const CONDITION_IDS = new Set<string>(CONDITIONS.map((row) => row.id));

export type PlayState = {
  currentHp: number | null;
  tempHp: number;
  hitDiceLeft: number | null;
  deathSuccesses: number;
  deathFailures: number;
  conditions: string[];
  exhaustion: number;
  inspiration: boolean;
  cp: number;
  sp: number;
  ep: number;
  gp: number;
  pp: number;
  gear: string[];
  /** Carried items with quantity. Gear names stay in sync for older cards. */
  pack: { name: string; qty: number; container: string | null }[];
  armorId: string | null;
  /** Null means the class default. */
  shield: boolean | null;
  weaponIds: string[];
  masteryIds: string[];
  fightingStyle: string | null;
  expertiseIds: string[];
  preparedSpells: string[];
  /** Cantrips this character knows. Stored on the table card, no schema change. */
  knownCantrips: string[];
  slotsUsed: number[];
  primalOrder: "magician" | "warden" | null;
  gamingSet: string | null;
  featureUses: Record<string, number>;
  classSkills: string[];
  originLanguages: string[];
  fighterKit: "a" | "b" | "c" | null;
  soldierKit: "a" | "b" | null;
  /** Starting kit gold is granted once, even if the recruit switches kits. */
  kitGoldGranted: boolean;
  dead: boolean;
  /** Phantom: skill or tool chosen after the last rest. */
  whispersPick: string | null;
  /** Up to three attuned item names. Stored on the table card, no schema change. */
  attuned: string[];
  /** Spell this character is concentrating on, if any. */
  concentration: string | null;
  rollLog: { label: string; total: number; detail: string }[];
  customAttacks: { name: string; toHit: number; damage: string; range: string }[];
  customSpells: { name: string; level: number; text: string }[];
  grantedSpells: string[];
};

export const EMPTY_PLAY: PlayState = {
  currentHp: null,
  tempHp: 0,
  hitDiceLeft: null,
  deathSuccesses: 0,
  deathFailures: 0,
  conditions: [],
  exhaustion: 0,
  inspiration: false,
  cp: 0,
  sp: 0,
  ep: 0,
  gp: 0,
  pp: 0,
  gear: [],
  pack: [],
  armorId: null,
  shield: null,
  weaponIds: [],
  masteryIds: [],
  fightingStyle: null,
  expertiseIds: [],
  preparedSpells: [],
  knownCantrips: [],
  slotsUsed: [],
  primalOrder: null,
  gamingSet: null,
  featureUses: {},
  classSkills: [],
  originLanguages: [],
  fighterKit: null,
  soldierKit: null,
  kitGoldGranted: false,
  dead: false,
  whispersPick: null,
  attuned: [],
  concentration: null,
  rollLog: [],
  customAttacks: [],
  customSpells: [],
  grantedSpells: [],
};

function whole(value: unknown, min: number, max: number): number | null {
  const number = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(number)) return null;
  return Math.min(max, Math.max(min, Math.floor(number)));
}

function textList(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const rows: string[] = [];
  for (const item of value) {
    const text = String(item ?? "").trim().slice(0, 80);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(text);
    if (rows.length >= limit) break;
  }
  return rows;
}

export function normalizePlay(value: unknown): PlayState {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const order = raw.primalOrder === "magician" || raw.primalOrder === "warden" ? raw.primalOrder : null;
  const gaming = typeof raw.gamingSet === "string" && (GAMING_SETS as readonly string[]).includes(raw.gamingSet) ? raw.gamingSet : null;
  const exhaustion = whole(raw.exhaustion, 0, 6) ?? 0;
  const deathFailures = whole(raw.deathFailures, 0, 3) ?? 0;
  const fighterKit = raw.fighterKit === "a" || raw.fighterKit === "b" || raw.fighterKit === "c" ? raw.fighterKit : null;
  const soldierKit = raw.soldierKit === "a" || raw.soldierKit === "b" ? raw.soldierKit : null;
  const featureUses: Record<string, number> = {};
  if (raw.featureUses && typeof raw.featureUses === "object" && !Array.isArray(raw.featureUses)) {
    for (const [key, value] of Object.entries(raw.featureUses as Record<string, unknown>)) {
      const count = whole(value, 0, 100);
      if (count != null && /^[a-z0-9_]{1,40}$/.test(key)) featureUses[key] = count;
    }
  }
  return {
    currentHp: whole(raw.currentHp, 0, 999),
    tempHp: whole(raw.tempHp, 0, 999) ?? 0,
    hitDiceLeft: whole(raw.hitDiceLeft, 0, 40),
    deathSuccesses: whole(raw.deathSuccesses, 0, 3) ?? 0,
    deathFailures,
    conditions: textList(raw.conditions, 14).map((id) => id.toLowerCase()).filter((id) => CONDITION_IDS.has(id)),
    exhaustion,
    inspiration: raw.inspiration === true,
    cp: whole(raw.cp, 0, 99999) ?? 0,
    sp: whole(raw.sp, 0, 99999) ?? 0,
    ep: whole(raw.ep, 0, 99999) ?? 0,
    gp: whole(raw.gp, 0, 99999) ?? 0,
    pp: whole(raw.pp, 0, 99999) ?? 0,
    gear: textList(raw.gear, 40),
    pack: parsePack(raw.pack),
    armorId: typeof raw.armorId === "string" && raw.armorId.trim() ? raw.armorId.trim().slice(0, 40) : null,
    shield: raw.shield === true ? true : raw.shield === false ? false : null,
    weaponIds: textList(raw.weaponIds, 8),
    masteryIds: textList(raw.masteryIds, 6),
    fightingStyle: typeof raw.fightingStyle === "string" && raw.fightingStyle.trim() ? raw.fightingStyle.trim().slice(0, 40) : null,
    expertiseIds: textList(raw.expertiseIds, 6),
    preparedSpells: textList(raw.preparedSpells, 30),
    knownCantrips: textList(raw.knownCantrips, 8),
    slotsUsed: Array.isArray(raw.slotsUsed) ? raw.slotsUsed.slice(0, 9).map((item) => whole(item, 0, 9) ?? 0) : [],
    primalOrder: order,
    gamingSet: gaming,
    featureUses,
    classSkills: textList(raw.classSkills, 2),
    originLanguages: textList(raw.originLanguages, 2),
    fighterKit,
    soldierKit,
    kitGoldGranted: raw.kitGoldGranted === true || Boolean(fighterKit || soldierKit),
    dead: raw.dead === true || exhaustion >= 6 || deathFailures >= 3,
    whispersPick: typeof raw.whispersPick === "string" && raw.whispersPick.trim() ? raw.whispersPick.trim().slice(0, 80) : null,
    attuned: textList(raw.attuned, 3),
    concentration: typeof raw.concentration === "string" && raw.concentration.trim() ? raw.concentration.trim().slice(0, 80) : null,
    rollLog: parseRollLog(raw.rollLog),
    customAttacks: parseCustomAttacks(raw.customAttacks),
    customSpells: parseCustomSpells(raw.customSpells),
    grantedSpells: textList(raw.grantedSpells, 20),
  };
}

function parsePack(value: unknown): PlayState["pack"] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 40).flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as { name?: unknown; qty?: unknown; container?: unknown };
    const name = typeof item.name === "string" ? item.name.trim().slice(0, 80) : "";
    if (!name) return [];
    return [{
      name,
      qty: whole(item.qty, 0, 999) ?? 1,
      container: typeof item.container === "string" && item.container.trim() ? item.container.trim().slice(0, 80) : null,
    }];
  });
}

function parseRollLog(value: unknown): PlayState["rollLog"] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 20).flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as { label?: unknown; total?: unknown; detail?: unknown };
    const label = typeof item.label === "string" ? item.label.trim().slice(0, 80) : "";
    const total = whole(item.total, -99, 999);
    if (!label || total == null) return [];
    return [{ label, total, detail: typeof item.detail === "string" ? item.detail.trim().slice(0, 160) : "" }];
  });
}

function parseCustomAttacks(value: unknown): PlayState["customAttacks"] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 12).flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as { name?: unknown; toHit?: unknown; damage?: unknown; range?: unknown };
    const name = typeof item.name === "string" ? item.name.trim().slice(0, 80) : "";
    const toHit = whole(item.toHit, -20, 30);
    if (!name || toHit == null) return [];
    return [{
      name,
      toHit,
      damage: typeof item.damage === "string" ? item.damage.trim().slice(0, 40) : "",
      range: typeof item.range === "string" ? item.range.trim().slice(0, 40) : "5 ft",
    }];
  });
}

function parseCustomSpells(value: unknown): PlayState["customSpells"] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 20).flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as { name?: unknown; level?: unknown; text?: unknown };
    const name = typeof item.name === "string" ? item.name.trim().slice(0, 80) : "";
    if (!name) return [];
    return [{
      name,
      level: whole(item.level, 0, 9) ?? 0,
      text: typeof item.text === "string" ? item.text.trim().slice(0, 400) : "Named on your card.",
    }];
  });
}

export function isGamingSet(id: string | null | undefined): boolean {
  return Boolean(id && (GAMING_SETS as readonly string[]).includes(id));
}
