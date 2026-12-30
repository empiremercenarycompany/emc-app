"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionClient, asImpact, dbError } from "@/lib/action-client";
import { backgroundById, papersMissing, recruitScores } from "@/lib/rules/backgrounds";
import { normalizePlay } from "@/lib/rules/play-state";
import { isSignupSpecies } from "@/lib/rules/species-blurbs";
import { resolveCreationGrants } from "@/lib/rules/proficiency-grants";
import type { AbilityName } from "@/lib/rules/starting-array";
import type { ActionResult } from "@/lib/types";

export async function createCharacter(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };

  const name = String(formData.get("name") ?? "");
  const species = String(formData.get("species") ?? "");
  const backgroundId = String(formData.get("background_id") ?? "");
  const mode = String(formData.get("bonus_mode") ?? "");
  const plus2 = String(formData.get("plus2") ?? "") as AbilityName;
  const plus1 = String(formData.get("plus1") ?? "") as AbilityName;
  const background = backgroundById(backgroundId);
  const toolId = String(formData.get("tool_id") ?? "");
  const featPicks = formData.getAll("feat_pick").map((value) => String(value));
  const speciesPick = String(formData.get("species_pick") ?? "");
  const humanFeat = String(formData.get("human_feat") ?? "");
  const humanFeatPicks = formData.getAll("human_feat_pick").map((value) => String(value));
  const speciesOption = String(formData.get("species_option") ?? "");
  const scores =
    background && (mode === "plus1" || mode === "plus2")
      ? recruitScores(mode, background.abilities, plus2, plus1)
      : null;
  const missing = papersMissing({ name, species, backgroundId, scores });
  if (missing.length > 0) return { error: missing[0] };
  if (!isSignupSpecies(species)) return { error: "Choose your people." };
  const grants = resolveCreationGrants({
    backgroundId,
    speciesId: species,
    toolId,
    featPicks,
    speciesPick,
    humanFeat,
    humanFeatPicks,
    speciesOption,
  });
  if (!grants.ok) return { error: grants.missing[0] };

  const { error: rpcError } = await supabase.rpc("file_recruitment_papers", {
    p_name: name,
    p_species: species,
    p_background_id: backgroundId,
    p_tool_id: toolId,
    p_bonus_mode: mode,
    p_plus2: plus2,
    p_plus1: plus1,
    p_pronouns: String(formData.get("pronouns") ?? ""),
    p_feat_picks: featPicks,
    p_species_pick: speciesPick,
    p_human_feat: humanFeat,
    p_human_feat_picks: humanFeatPicks,
    p_species_option: speciesOption,
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  revalidatePath("/");
  redirect("/goals/first");
}

export async function saveTableCard(characterId: string, play: unknown): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const next = normalizePlay(play);
  const { data: row, error: readError } = await supabase
    .from("characters")
    .select("id, background_id, play")
    .eq("id", characterId)
    .maybeSingle();
  const missing = dbError(readError);
  if (missing) return { error: missing };
  if (!row) return { error: "That sheet is not in this company." };
  const stored = normalizePlay(row.play);
  const { data: settings } = await supabase.from("inventory_settings").select("player_coin_edits").eq("id", 1).maybeSingle();
  const kitGrant = !stored.kitGoldGranted && next.kitGoldGranted;
  if (settings && settings.player_coin_edits !== true && !kitGrant) {
    next.cp = stored.cp;
    next.sp = stored.sp;
    next.ep = stored.ep;
    next.gp = stored.gp;
    next.pp = stored.pp;
  }
  const patch: { play: ReturnType<typeof normalizePlay>; profession_tool?: string } = { play: next };
  if (next.gamingSet && backgroundById(String(row.background_id ?? ""))?.toolChoice === "gaming") {
    patch.profession_tool = next.gamingSet;
  }
  const { error: updateError } = await supabase.from("characters").update(patch).eq("id", characterId);
  const message = dbError(updateError);
  if (message) return { error: message };
  revalidatePath("/character");
  return { ok: true };
}

export async function saveNotes(formData: FormData): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const { error: updateError } = await supabase
    .from("characters")
    .update({ notes: String(formData.get("notes") ?? "") })
    .eq("user_id", user.id);
  const message = dbError(updateError);
  if (message) return { error: message };
  revalidatePath("/character");
  return { ok: true };
}

export async function spendIncrease(formData: FormData): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { data, error: rpcError } = await supabase.rpc("spend_attribute_points", {
    p_character_id: String(formData.get("character_id")),
    p_strength: Number(formData.get("strength")),
    p_dexterity: Number(formData.get("dexterity")),
    p_constitution: Number(formData.get("constitution")),
    p_intelligence: Number(formData.get("intelligence")),
    p_wisdom: Number(formData.get("wisdom")),
    p_charisma: Number(formData.get("charisma")),
  });
  const message = dbError(rpcError);
  if (message) return { error: message };
  revalidatePath("/character");
  revalidatePath("/");
  return { impact: asImpact(data) };
}

export async function saveDisplayName(formData: FormData): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const displayName = String(formData.get("display_name") ?? "").trim();
  const { error: updateError } = await supabase
    .from("profiles")
    .update({ display_name: displayName || null })
    .eq("id", user.id);
  const message = dbError(updateError);
  if (message) return { error: message };
  revalidatePath("/");
  return { ok: true };
}
