"use server";

import { revalidatePath } from "next/cache";
import { actionClient, dbError, requireRole } from "@/lib/action-client";
import {
  LOOT_IMAGE_BUCKET,
  lootImageExtension,
  lootImageObjectName,
  lootImageRejection,
} from "@/lib/loot-images";
import { lootLineUrlError, parseLootBatches } from "@/lib/session-loot";
import type { ActionResult } from "@/lib/types";

function refresh() {
  revalidatePath("/dm/loot");
  revalidatePath("/dm");
  revalidatePath("/character");
  revalidatePath("/squad");
}

export async function stageLootBatch(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("dm");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const parsed = parseLootBatches(String(formData.get("batch_json") ?? ""));
  if ("error" in parsed) return parsed;
  for (const batch of parsed.batches) {
    const { error: rpcError } = await supabase.rpc("stage_loot_batch", { p_batch: batch });
    const message = dbError(rpcError);
    if (message) return { error: message };
  }
  refresh();
  return {
    ok: true,
    note: `Staged ${parsed.batches.length} session list${parsed.batches.length === 1 ? "" : "s"} for review.`,
  };
}

export async function setLootLine(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("dm");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const owner = String(formData.get("owner") ?? "unassigned");
  const [ownerType, ownerId] = owner.includes(":") ? owner.split(":") : [owner, ""];
  const fields = {
    image_url: String(formData.get("image_url") ?? ""),
    dndbeyond_url: String(formData.get("dndbeyond_url") ?? ""),
    dndbeyond_kind: String(formData.get("dndbeyond_kind") ?? ""),
  };
  const urlError = lootLineUrlError(fields);
  if (urlError) return { error: urlError };
  const { error: rpcError } = await supabase.rpc("set_loot_line", {
    p_line_id: String(formData.get("line_id") ?? ""),
    p_owner_type: ownerType,
    p_character_id: ownerType === "character" ? ownerId : null,
    p_squad_id: ownerType === "squad" ? ownerId : null,
    p_decision: String(formData.get("decision") ?? "include"),
    p_award_quote: String(formData.get("award_quote") ?? ""),
    p_award_time: String(formData.get("award_time") ?? ""),
    p_acceptance_quote: String(formData.get("acceptance_quote") ?? ""),
    p_acceptance_time: String(formData.get("acceptance_time") ?? ""),
    p_image_url: fields.image_url,
    p_dndbeyond_url: fields.dndbeyond_url,
    p_dndbeyond_kind: fields.dndbeyond_kind,
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}

export async function uploadLootImage(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("dm");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const lineId = String(formData.get("line_id") ?? "");
  const file = formData.get("image");
  if (!(file instanceof File)) return { error: "Choose an image." };
  const rejection = lootImageRejection({ type: file.type, size: file.size });
  if (rejection) return { error: rejection };
  const ext = lootImageExtension(file.type);
  const objectName = ext ? lootImageObjectName(lineId, ext) : null;
  if (!objectName) return { error: "That line could not take an image." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { error: uploadError } = await supabase.storage.from(LOOT_IMAGE_BUCKET).upload(objectName, bytes, {
    upsert: true,
    contentType: file.type,
    cacheControl: "3600",
  });
  if (uploadError) return { error: dbError(uploadError) ?? "That image could not be saved." };
  const siblings = ["webp", "jpg", "png"].filter((item) => item !== ext);
  await Promise.all(
    siblings.map((item) => supabase.storage.from(LOOT_IMAGE_BUCKET).remove([`${lineId}/image.${item}`])),
  );
  const { error: rpcError } = await supabase.rpc("set_loot_image_path", {
    p_line_id: lineId,
    p_image_path: objectName,
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true, note: "Image saved on this line." };
}

export async function approveLootBatch(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("dm");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { data, error: rpcError } = await supabase.rpc("approve_loot_batch", {
    p_batch_id: String(formData.get("batch_id") ?? ""),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true, note: `Approved. ${Number(data) || 0} lines added to the app.` };
}

export async function dismissLootBatch(formData: FormData): Promise<ActionResult> {
  const denied = await requireRole("dm");
  if (denied) return denied;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("dismiss_loot_batch", {
    p_batch_id: String(formData.get("batch_id") ?? ""),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refresh();
  return { ok: true };
}
