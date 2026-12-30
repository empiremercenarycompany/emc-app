/** Structured inventory rows for the sheet. Notes never grant items. */

export type ItemKind = "mundane" | "consumable" | "magic";

export type SheetItem = {
  id: string;
  name: string;
  quantity: number;
  equipped: boolean;
  attuned: boolean;
  containerId: string | null;
  status: string;
  source: "srd-5.2" | "homebrew";
  kind: ItemKind;
  weight: number;
  requiresAttunement: boolean;
  container: boolean;
  armorId: string | null;
  weaponId: string | null;
  shield: boolean;
  awardQuote?: string | null;
  awardTime?: string | null;
  acceptanceQuote?: string | null;
  acceptanceTime?: string | null;
  imageSrc?: string | null;
  dndbeyondUrl?: string | null;
  dndbeyondKind?: string | null;
};

export type InventorySettings = {
  playerCoinEdits: boolean;
  playerItemAdds: boolean;
  playerHoldingsVisible: boolean;
  playerSplitVisible: boolean;
  splitPersonal: number;
  splitSquad: number;
  splitCompany: number;
  downtimePerSession: number;
  downtimePerLog: number;
  downtimeLogWeekCap: number;
  downtimeMinTry: number;
  downtimeResolver: "staff" | "player";
};

export const DEFAULT_INVENTORY_SETTINGS: InventorySettings = {
  playerCoinEdits: false,
  playerItemAdds: false,
  playerHoldingsVisible: true,
  playerSplitVisible: false,
  splitPersonal: 40,
  splitSquad: 40,
  splitCompany: 20,
  downtimePerSession: 1,
  downtimePerLog: 1,
  downtimeLogWeekCap: 2,
  downtimeMinTry: 2,
  downtimeResolver: "staff",
};

export function sourceLabel(source: SheetItem["source"]): string {
  return source === "homebrew" ? "Homebrew" : "Official 2024";
}

export function carriedWeight(items: SheetItem[]): number {
  return items
    .filter((item) => item.status === "held")
    .reduce((sum, item) => sum + item.weight * item.quantity, 0);
}

export function attunedCount(items: SheetItem[]): number {
  return items.filter((item) => item.status === "held" && item.attuned).length;
}

export function parseItemPayload(payload: unknown): Pick<SheetItem, "kind" | "weight" | "requiresAttunement" | "container" | "armorId" | "weaponId" | "shield"> {
  const raw = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const kind = raw.kind === "consumable" || raw.kind === "magic" ? raw.kind : "mundane";
  const weight = typeof raw.weight === "number" && Number.isFinite(raw.weight) ? Math.max(0, raw.weight) : 0;
  return {
    kind,
    weight,
    requiresAttunement: raw.requiresAttunement === true,
    container: raw.container === true,
    armorId: typeof raw.armorId === "string" ? raw.armorId : null,
    weaponId: typeof raw.weaponId === "string" ? raw.weaponId : null,
    shield: raw.shield === true,
  };
}
