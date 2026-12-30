"use server";

import { revalidatePath } from "next/cache";
import { actionClient, dbError, requireRole } from "@/lib/action-client";
import type { ActionResult } from "@/lib/types";

function refresh() {
  revalidatePath("/character");
  revalidatePath("/squad");
  revalidatePath("/dm");
}

export async function setItemEquipped(rowId: string, equipped: boolean): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("set_owned_item_equipped", { p_row_id: rowId, p_equipped: equipped });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function setItemContainer(rowId: string, containerId: string | null): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("set_owned_item_container", { p_row_id: rowId, p_container_id: containerId });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function setItemAttuned(rowId: string, attuned: boolean): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("set_owned_item_attuned", { p_row_id: rowId, p_attuned: attuned });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function useConsumable(rowId: string): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("use_owned_consumable", { p_row_id: rowId });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function requestInventoryChange(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const characterId = String(formData.get("character_id") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const payload =
    kind === "coin"
      ? {
          kind: "adjustment",
          gp: Number(formData.get("gp") ?? 0),
          sp: Number(formData.get("sp") ?? 0),
          cp: Number(formData.get("cp") ?? 0),
          note: String(formData.get("note") ?? ""),
        }
      : {
          itemId: String(formData.get("item_id") ?? ""),
          quantity: Number(formData.get("quantity") ?? 1),
          note: String(formData.get("note") ?? ""),
        };
  const { error: rpcError } = await supabase.rpc("submit_inventory_request", {
    p_character_id: characterId,
    p_kind: kind,
    p_payload: payload,
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function withdrawInventoryRequest(requestId: string): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("withdraw_inventory_request", { p_request_id: requestId });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function addCatalogItem(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("add_catalog_item", {
    p_character_id: String(formData.get("character_id") ?? ""),
    p_item_id: String(formData.get("item_id") ?? ""),
    p_quantity: Number(formData.get("quantity") ?? 1),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function staffGrantItem(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("staff");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("grant_character_item", {
    p_character_id: String(formData.get("character_id") ?? ""),
    p_item_id: String(formData.get("item_id") ?? ""),
    p_quantity: Number(formData.get("quantity") ?? 1),
    p_ledger_item_id: String(formData.get("ledger_item_id") ?? "") || null,
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function staffRecordCoins(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("staff");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("record_coin_change", {
    p_character_id: String(formData.get("character_id") ?? ""),
    p_kind: String(formData.get("kind") ?? "adjustment"),
    p_cp: Number(formData.get("cp") ?? 0),
    p_sp: Number(formData.get("sp") ?? 0),
    p_ep: Number(formData.get("ep") ?? 0),
    p_gp: Number(formData.get("gp") ?? 0),
    p_pp: Number(formData.get("pp") ?? 0),
    p_note: String(formData.get("note") ?? ""),
    p_ledger_txn_id: String(formData.get("ledger_txn_id") ?? "") || null,
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function staffResolveInventoryRequest(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("staff");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("resolve_inventory_request", {
    p_request_id: String(formData.get("request_id") ?? ""),
    p_approve: String(formData.get("approve") ?? "") === "yes",
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function staffSaveInventorySettings(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("staff");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("save_inventory_settings", {
    p_patch: {
      player_coin_edits: formData.get("player_coin_edits") === "on",
      player_item_adds: formData.get("player_item_adds") === "on",
      player_holdings_visible: formData.get("player_holdings_visible") === "on",
      player_split_visible: formData.get("player_split_visible") === "on",
      split_personal: Number(formData.get("split_personal") ?? 40),
      split_squad: Number(formData.get("split_squad") ?? 40),
      split_company: Number(formData.get("split_company") ?? 20),
      downtime_per_session: Number(formData.get("downtime_per_session") ?? 1),
      downtime_per_log: Number(formData.get("downtime_per_log") ?? 1),
      downtime_log_week_cap: Number(formData.get("downtime_log_week_cap") ?? 2),
      downtime_min_try: Number(formData.get("downtime_min_try") ?? 4),
      downtime_resolver: String(formData.get("downtime_resolver") ?? "staff"),
    },
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function openDowntimeGoal(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("open_downtime_goal", {
    p_character_id: String(formData.get("character_id") ?? ""),
    p_tier_id: String(formData.get("tier_id") ?? ""),
    p_title: String(formData.get("title") ?? ""),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function submitDowntimeRequest(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("submit_downtime_request", {
    p_goal_id: String(formData.get("goal_id") ?? ""),
    p_stake: Number(formData.get("stake") ?? 1),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function withdrawDowntimeRequest(requestId: string): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("withdraw_downtime_request", { p_request_id: requestId });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function staffGrantDowntime(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("staff");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("grant_downtime", {
    p_character_id: String(formData.get("character_id") ?? ""),
    p_amount: Number(formData.get("amount") ?? 0),
    p_reason: String(formData.get("reason") ?? "Session attendance"),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function resolveDowntimeRequest(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("resolve_downtime_request", {
    p_request_id: String(formData.get("request_id") ?? ""),
    p_roll: Number(formData.get("roll") ?? 0),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function staffCompleteDowntimeGoal(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("staff");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("complete_downtime_goal", {
    p_goal_id: String(formData.get("goal_id") ?? ""),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}
