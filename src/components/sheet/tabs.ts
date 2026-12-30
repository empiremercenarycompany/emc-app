/** Sheet tabs for table play. Old query names still open the matching view. */

export const SHEET_TABS = [
  { id: "stats", label: "Stats" },
  { id: "actions", label: "Actions" },
  { id: "spells", label: "Spells" },
  { id: "gear", label: "Gear" },
  { id: "features", label: "Features" },
  { id: "growth", label: "Growth" },
] as const;

export type SheetTabId = (typeof SHEET_TABS)[number]["id"];

const ALIASES: Record<string, SheetTabId> = {
  stats: "stats",
  overview: "stats",
  skills: "stats",
  actions: "actions",
  spells: "spells",
  gear: "gear",
  features: "features",
  story: "features",
  growth: "growth",
  progress: "growth",
};

export function sheetTabIndex(raw: string | null | undefined): number {
  const id = ALIASES[(raw ?? "").trim().toLowerCase()] ?? "stats";
  return Math.max(
    0,
    SHEET_TABS.findIndex((tab) => tab.id === id),
  );
}

export function sheetTabId(index: number): SheetTabId {
  return SHEET_TABS[index]?.id ?? "stats";
}
