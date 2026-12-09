"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionClient, dbError } from "@/lib/action-client";
import {
  assignPreviewToUi,
  assignSubmitToUi,
  claimPreviewToUi,
  claimSubmitToUi,
  type AssignLook,
  type ClaimUi,
} from "@/lib/rules/character-claims";
import type { ActionResult } from "@/lib/types";

/**
 * Claim codes and email assign. Each call goes through the signed-in user.
 * The database functions raise "DM role required" for the table screen.
 * This file does not use a service role key, and it does not log codes.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refreshOfficerList() {
  revalidatePath("/dm/characters");
}

export async function issueClaim(formData: FormData): Promise<{ error: string } | { code: string }> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const characterId = String(formData.get("character_id") ?? "").trim();
  if (!UUID.test(characterId)) return { error: "Choose a character." };
  const { data, error: rpcError } = await supabase.rpc("dm_issue_character_claim", {
    p_character_id: characterId,
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  const row = data && typeof data === "object" ? (data as { code?: unknown }) : null;
  const code = typeof row?.code === "string" ? row.code.trim() : "";
  if (!code) return { error: "The code could not be issued. Try again." };
  refreshOfficerList();
  return { code };
}

export async function revokeClaim(formData: FormData): Promise<ActionResult> {
  if (String(formData.get("confirm") ?? "") !== "yes") return { error: "Confirm the cancel first." };
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const characterId = String(formData.get("character_id") ?? "").trim();
  if (!UUID.test(characterId)) return { error: "Choose a character." };
  const { error: rpcError } = await supabase.rpc("dm_revoke_character_claim", {
    p_character_id: characterId,
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  refreshOfficerList();
  return { ok: true };
}

export async function previewAssign(formData: FormData): Promise<{ error: string } | AssignLook> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const characterId = String(formData.get("character_id") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  if (!UUID.test(characterId)) return { error: "Choose a character." };
  if (!email) return { error: "Enter the player's email." };
  const { data, error: rpcError } = await supabase.rpc("dm_preview_assign", {
    p_character_id: characterId,
    p_email: email,
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  return assignPreviewToUi(data, characterId);
}

export async function assignCharacter(
  formData: FormData,
): Promise<{ error: string } | { ok: true } | AssignLook> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const characterId = String(formData.get("character_id") ?? "").trim();
  const profileId = String(formData.get("profile_id") ?? "").trim();
  const displayName = String(formData.get("display_name") ?? "").trim();
  const overwrite = String(formData.get("overwrite") ?? "") === "true";
  if (!UUID.test(characterId) || !UUID.test(profileId)) return { error: "Choose a player first." };
  const { data, error: rpcError } = await supabase.rpc("dm_assign_character", {
    p_character_id: characterId,
    p_profile_id: profileId,
    p_overwrite: overwrite,
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  const result = assignSubmitToUi(data, { profileId, characterId, displayName });
  if ("ok" in result) refreshOfficerList();
  return result;
}

export async function checkClaimCode(formData: FormData): Promise<{ error: string } | ClaimUi> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const code = String(formData.get("code") ?? "").trim();
  if (!code) return { error: "Enter the code from your DM." };
  const { data, error: rpcError } = await supabase.rpc("claim_character_preview", { p_code: code });
  const message = dbError(rpcError);
  if (message) return { error: message };
  return claimPreviewToUi(data, code);
}

export async function claimCharacter(formData: FormData): Promise<{ error: string } | ClaimUi> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const code = String(formData.get("code") ?? "").trim();
  const overwrite = String(formData.get("overwrite") ?? "") === "true";
  if (!code) return { error: "Enter the code from your DM." };
  const { data, error: rpcError } = await supabase.rpc("claim_character", {
    p_code: code,
    p_overwrite: overwrite,
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  const result = claimSubmitToUi(data, code);
  if ("ok" in result) {
    revalidatePath("/");
    revalidatePath("/character");
    revalidatePath("/profile");
    redirect("/character");
  }
  return result;
}
