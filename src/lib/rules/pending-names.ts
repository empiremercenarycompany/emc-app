/**
 * Player-facing names and the one-line origins settings.
 * The id is what the database stores. Change a display name here.
 * That rename does not need a data migration.
 * pendingRename is for maintainers. Do not show the word "pending" to players.
 *
 * Provisional Batch E values: TRAIT_LABELS and INFERNI_EYES.
 */

export type PendingNameKind = "background" | "feat" | "species";

export type PendingName = {
  kind: PendingNameKind;
  id: string;
  displayName: string;
  /** True when the lore name is still waiting on a confirmation. */
  pendingRename?: boolean;
};

/** Charlatan shows under this name. Locked. */
export const CHARLATAN_DISPLAY_NAME = "Thumb-on-the-Scale";

/**
 * Origin feats a human may take at Level 0, on top of the background feat.
 * Alert, Lucky, and Healer stay background-only. Magic Initiate is never on this list.
 */
export const HUMAN_ORIGIN_FEATS = ["Crafter", "Skilled", "Brawler", "Musician", "Tough", "Savage Attacker"] as const;

export type HumanOriginFeat = (typeof HUMAN_ORIGIN_FEATS)[number];

/** Stored feat id for the brawler origin feat. Older rows may still say the legacy string. */
export const BRAWLER_FEAT_ID = "Brawler";
export const LEGACY_BRAWLER_FEAT_ID = "Tavern Brawler";
export const TOUGH_FEAT_ID = "Tough";
export const MUSICIAN_FEAT_ID = "Musician";

/** One Infernus, many Inferni. The sheet uses the plural. */
export const INFERNI_SINGULAR = "Infernus";

/**
 * Provisional Batch E labels. First picks. Stored trait keys stay inherited_edge,
 * steady_blood, and full_body_surge.
 */
export const TRAIT_LABELS = {
  inheritedEdge: "Inherited Edge",
  steadyBlood: "Steady Blood",
  fullBodySurge: "Full-Body Surge",
} as const;

/** Provisional Batch E. Inferni eyes. Never a glow at the edge of the iris. */
export const INFERNI_EYES = "eyes that catch and throw back the light";

export const PENDING_NAMES: readonly PendingName[] = [
  { kind: "background", id: "artisan", displayName: "Mender" },
  { kind: "background", id: "charlatan", displayName: CHARLATAN_DISPLAY_NAME },
  { kind: "background", id: "farmer", displayName: "Walled-Farm Hand" },
  { kind: "background", id: "guard", displayName: "Gate Warden" },
  { kind: "background", id: "hermit", displayName: "Bonesetter" },
  { kind: "background", id: "merchant", displayName: "Market Trader" },
  { kind: "background", id: "noble", displayName: "House Servant" },
  { kind: "background", id: "sailor", displayName: "Harbour Hand" },
  { kind: "background", id: "scribe", displayName: "Tally Clerk" },
  { kind: "background", id: "wayfarer", displayName: "Ruin Picker" },
  { kind: "background", id: "laborer", displayName: "Hauler" },
  { kind: "background", id: "hunter", displayName: "Hinterland Tracker" },
  { kind: "background", id: "tinker", displayName: "Salvage Mender" },
  { kind: "background", id: "entertainer", displayName: "Tavern Player" },
  { kind: "feat", id: "Crafter", displayName: "Make-Do" },
  { kind: "feat", id: "Tough", displayName: "Hard to Drop" },
  { kind: "feat", id: "Healer", displayName: "Field Patcher" },
  { kind: "feat", id: "Lucky", displayName: "Lucky Streak" },
  { kind: "feat", id: "Brawler", displayName: "Brawler" },
  { kind: "feat", id: LEGACY_BRAWLER_FEAT_ID, displayName: "Brawler" },
  { kind: "feat", id: "Musician", displayName: "Rallying Song" },
  { kind: "species", id: "aasimar", displayName: "Seraph" },
  { kind: "species", id: "tiefling", displayName: "Inferni" },
];

export function pendingDisplayName(kind: PendingNameKind, id: string | null | undefined): string | null {
  if (!id) return null;
  const row = PENDING_NAMES.find((entry) => entry.kind === kind && entry.id === id);
  return row?.displayName ?? null;
}

/** Map a stored feat string onto the id the rest of the app uses. */
export function storedFeatId(feat: string | null | undefined): string {
  const trimmed = feat?.trim() ?? "";
  if (trimmed.toLowerCase() === LEGACY_BRAWLER_FEAT_ID.toLowerCase()) return BRAWLER_FEAT_ID;
  return trimmed;
}

export function isBrawlerFeat(feat: string | null | undefined): boolean {
  return storedFeatId(feat) === BRAWLER_FEAT_ID;
}

export function isToughFeat(feat: string | null | undefined): boolean {
  return storedFeatId(feat).toLowerCase() === TOUGH_FEAT_ID.toLowerCase();
}

/** Human Level 0 feats, minus the one the background already gave them. */
export function humanFeatChoices(backgroundFeat: string | null | undefined): HumanOriginFeat[] {
  const taken = storedFeatId(backgroundFeat);
  return HUMAN_ORIGIN_FEATS.filter((id) => id !== taken);
}
