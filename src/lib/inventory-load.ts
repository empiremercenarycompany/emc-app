import type { SupabaseClient } from "@supabase/supabase-js";
import { EMPTY_PURSE, purseFromPlay, type CoinPurse } from "@/lib/rules/coins";
import {
  DEFAULT_INVENTORY_SETTINGS,
  parseItemPayload,
  type InventorySettings,
  type SheetItem,
} from "@/lib/rules/inventory";
import { LOCKED_DOWNTIME_TIERS } from "@/lib/rules/downtime";
import { mondayOfCompanyDate } from "@/lib/rules/downtime-earn";
import { COMPANY_ZONE, calendarDate, formatDate } from "@/lib/rules/dates";
import { lootImageSrc, signedLootImageUrl } from "@/lib/loot-images";
import { normalizePlay } from "@/lib/rules/play-state";

export type InventoryRequestRow = {
  id: string;
  kind: string;
  status: string;
  payload: Record<string, unknown>;
};

export type DowntimeGoalRow = {
  id: string;
  title: string;
  successes: number;
  required: number;
  status: string;
};

export type DowntimeRequestRow = {
  id: string;
  goalId: string;
  stake: number;
  status: string;
  roll: number | null;
  succeeded: boolean | null;
};

export type SheetHoldings = {
  squadName: string | null;
  squadPurse: CoinPurse;
  companyPurse: CoinPurse;
  squadItems: { name: string; quantity: number }[];
  companyItems: { name: string; quantity: number }[];
};

export type SheetInventory = {
  settings: InventorySettings;
  coins: CoinPurse;
  items: SheetItem[];
  catalog: { id: string; name: string }[];
  notes: string[];
  requests: InventoryRequestRow[];
  holdings: SheetHoldings | null;
  downtime: number;
  downtimeReserved: number;
  goals: DowntimeGoalRow[];
  downtimeRequests: DowntimeRequestRow[];
  tiers: { id: string; name: string; successesRequired: number }[];
  goalAwardsThisWeek: number;
};

function settingsFrom(row: Record<string, unknown> | null): InventorySettings {
  if (!row) return DEFAULT_INVENTORY_SETTINGS;
  return {
    playerCoinEdits: row.player_coin_edits === true,
    playerItemAdds: row.player_item_adds === true,
    playerHoldingsVisible: row.player_holdings_visible !== false,
    playerSplitVisible: row.player_split_visible === true,
    splitPersonal: Number(row.split_personal ?? 40),
    splitSquad: Number(row.split_squad ?? 40),
    splitCompany: Number(row.split_company ?? 20),
    downtimePerSession: Number(row.downtime_per_session ?? 1),
    downtimePerLog: Number(row.downtime_per_log ?? 1),
    downtimeLogWeekCap: Number(row.downtime_log_week_cap ?? 2),
    downtimeMinTry: Number(row.downtime_min_try ?? 2),
    downtimeResolver: row.downtime_resolver === "player" ? "player" : "staff",
  };
}

function sumPurse(rows: { cp?: number; sp?: number; ep?: number; gp?: number; pp?: number }[] | null): CoinPurse {
  return (rows ?? []).reduce<CoinPurse>(
    (sum, row) => ({
      cp: sum.cp + Number(row.cp ?? 0),
      sp: sum.sp + Number(row.sp ?? 0),
      ep: sum.ep + Number(row.ep ?? 0),
      gp: sum.gp + Number(row.gp ?? 0),
      pp: sum.pp + Number(row.pp ?? 0),
    }),
    { ...EMPTY_PURSE },
  );
}

export async function loadSheetInventory(
  supabase: SupabaseClient,
  character: { id: string; squad_id: string | null; play: unknown },
): Promise<SheetInventory> {
  await supabase.rpc("sync_downtime_awards", { p_character_id: character.id });
  const adopted = await supabase.rpc("adopt_legacy_coins", { p_character_id: character.id });
  const play = normalizePlay(character.play);
  if (adopted.error) {
    return {
      settings: DEFAULT_INVENTORY_SETTINGS,
      coins: purseFromPlay(play),
      items: [],
      catalog: [],
      notes: play.gear,
      requests: [],
      holdings: null,
      downtime: 0,
      downtimeReserved: 0,
      goals: [],
      downtimeRequests: [],
      tiers: LOCKED_DOWNTIME_TIERS,
      goalAwardsThisWeek: 0,
    };
  }
  const [settingsRow, coins, items, catalog, requests, goals, downtimeRows, downtimeLog, squad] = await Promise.all([
    supabase.from("inventory_settings").select("*").eq("id", 1).maybeSingle(),
    supabase.from("coin_transactions").select("cp, sp, ep, gp, pp").eq("character_id", character.id).eq("purse", "personal"),
    supabase
      .from("character_items")
      .select(
        "id, quantity, equipped, attuned, container_id, status, award_quote, award_time, acceptance_quote, acceptance_time, image_url, image_path, dndbeyond_url, dndbeyond_kind, content_items(name, source, payload)",
      )
      .eq("character_id", character.id),
    supabase.from("content_items").select("id, name, source").eq("source", "srd-5.2").order("name"),
    supabase.from("inventory_requests").select("id, kind, status, payload").eq("character_id", character.id).order("created_at", { ascending: false }),
    supabase.from("downtime_goals").select("id, title, successes, required, status").eq("character_id", character.id),
    supabase.from("downtime_requests").select("id, goal_id, stake, status, roll, succeeded").eq("character_id", character.id).order("created_at", { ascending: false }),
    supabase.from("downtime_ledger").select("delta, source_kind, week_start").eq("character_id", character.id),
    character.squad_id ? supabase.from("squads").select("id, name").eq("id", character.squad_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const settings = settingsFrom((settingsRow.data as Record<string, unknown> | null) ?? null);
  const coinRows = coins.data ?? [];
  let itemRows = (items.data ?? []) as Record<string, unknown>[];
  if (items.error) {
    const fallback = await supabase
      .from("character_items")
      .select("id, quantity, equipped, attuned, container_id, status, content_items(name, source, payload)")
      .eq("character_id", character.id);
    itemRows = (fallback.data ?? []) as Record<string, unknown>[];
  }
  const sheetItems: SheetItem[] = [];
  for (const row of itemRows) {
    const item = row.content_items as { name?: string; source?: string; payload?: unknown } | { name?: string; source?: string; payload?: unknown }[] | null;
    const content = Array.isArray(item) ? item[0] : item;
    if (!content?.name) continue;
    const payload = parseItemPayload(content.payload);
    const signed = await signedLootImageUrl(supabase, row.image_path ? String(row.image_path) : null);
    sheetItems.push({
      id: String(row.id),
      name: content.name,
      quantity: Number(row.quantity) || 0,
      equipped: Boolean(row.equipped),
      attuned: Boolean(row.attuned),
      containerId: row.container_id ? String(row.container_id) : null,
      status: String(row.status ?? "held"),
      source: content.source === "homebrew" ? "homebrew" : "srd-5.2",
      awardQuote: row.award_quote ? String(row.award_quote) : null,
      awardTime: row.award_time ? String(row.award_time) : null,
      acceptanceQuote: row.acceptance_quote ? String(row.acceptance_quote) : null,
      acceptanceTime: row.acceptance_time ? String(row.acceptance_time) : null,
      imageSrc: lootImageSrc(row.image_url ? String(row.image_url) : null, signed),
      dndbeyondUrl: row.dndbeyond_url ? String(row.dndbeyond_url) : null,
      dndbeyondKind: row.dndbeyond_kind ? String(row.dndbeyond_kind) : null,
      ...payload,
    });
  }
  let holdings: SheetHoldings | null = null;
  if (settings.playerHoldingsVisible) {
    const [squadCoins, companyCoins, squadItems, companyItems] = await Promise.all([
      character.squad_id
        ? supabase.from("coin_transactions").select("cp, sp, ep, gp, pp").eq("purse", "squad").eq("squad_id", character.squad_id)
        : Promise.resolve({ data: [] }),
      supabase.from("coin_transactions").select("cp, sp, ep, gp, pp").eq("purse", "company"),
      character.squad_id
        ? supabase.from("character_items").select("quantity, content_items(name)").eq("owner_type", "squad").eq("owner_squad_id", character.squad_id)
        : Promise.resolve({ data: [] }),
      supabase.from("character_items").select("quantity, content_items(name)").eq("owner_type", "company"),
    ]);
    const named = (rows: { quantity?: number; content_items?: { name?: string } | { name?: string }[] | null }[] | null) =>
      (rows ?? []).flatMap((row) => {
        const item = Array.isArray(row.content_items) ? row.content_items[0] : row.content_items;
        if (!item?.name) return [];
        return [{ name: item.name, quantity: Number(row.quantity) || 0 }];
      });
    holdings = {
      squadName: (squad.data as { name?: string } | null)?.name ?? null,
      squadPurse: sumPurse(squadCoins.data),
      companyPurse: sumPurse(companyCoins.data),
      squadItems: named(squadItems.data),
      companyItems: named(companyItems.data),
    };
  }
  const weekStart = mondayOfCompanyDate(formatDate(calendarDate(new Date(), COMPANY_ZONE)));
  const reserved = (downtimeRows.data ?? [])
    .filter((row) => row.status === "pending")
    .reduce((sum, row) => sum + Number(row.stake ?? 0), 0);
  return {
    settings,
    coins: coinRows.length > 0 ? sumPurse(coinRows) : purseFromPlay(play),
    items: sheetItems,
    catalog: (catalog.data ?? []).map((row) => ({ id: String(row.id), name: String(row.name) })),
    notes: play.gear,
    requests: (requests.data ?? []).map((row) => ({
      id: String(row.id),
      kind: String(row.kind),
      status: String(row.status),
      payload: (row.payload ?? {}) as Record<string, unknown>,
    })),
    holdings,
    downtime: (downtimeLog.data ?? []).reduce((sum, row) => sum + Number(row.delta ?? 0), 0),
    downtimeReserved: reserved,
    goals: (goals.data ?? []).map((row) => ({
      id: String(row.id),
      title: String(row.title),
      successes: Number(row.successes) || 0,
      required: Number(row.required) || 0,
      status: String(row.status),
    })),
    downtimeRequests: (downtimeRows.data ?? []).map((row) => ({
      id: String(row.id),
      goalId: String(row.goal_id),
      stake: Number(row.stake) || 0,
      status: String(row.status),
      roll: row.roll == null ? null : Number(row.roll),
      succeeded: row.succeeded == null ? null : Boolean(row.succeeded),
    })),
    tiers: LOCKED_DOWNTIME_TIERS,
    goalAwardsThisWeek: (downtimeLog.data ?? []).filter((row) => row.source_kind === "goal" && row.week_start === weekStart).length,
  };
}
