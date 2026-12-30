"use server";

import { readFileSync } from "node:fs";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { requireDashboardDm } from "@/lib/dm-dashboard/access";
import { normalizeCueName, type CueType } from "@/lib/dm-dashboard/cues";
import { SOUND_MAX_BYTES, STARTER_SOUNDS, soundRejection } from "@/lib/dm-dashboard/sound-library";
import type { ActionResult } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function touch() {
  revalidatePath("/dm/live");
}

function hexBytes(bytes: Buffer): string {
  return `\\x${bytes.toString("hex")}`;
}

export async function uploadSoundAsset(formData: FormData): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.guildId || !gate.user) return { error: gate.error ?? "Sign in first." };
  if (formData.get("rights") !== "yes") return { error: "Confirm you have the right to use this file." };
  const files = formData.getAll("files").filter((item): item is File => item instanceof File);
  if (files.length === 0) return { error: "Choose one or more sound files." };
  for (const file of files) {
    const rejection = soundRejection(file);
    if (rejection) return { error: rejection };
    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.byteLength > SOUND_MAX_BYTES) return { error: "That sound is over 4 MB." };
    const { error } = await gate.supabase.from("dm_sound_assets").insert({
      guild_id: gate.guildId,
      title: String(formData.get("title") ?? "").trim() || file.name.replace(/\.[^.]+$/, ""),
      author: String(formData.get("author") ?? "").trim() || null,
      source_url: String(formData.get("source_url") ?? "").trim() || null,
      license: String(formData.get("license") ?? "").trim() || "DM upload",
      license_url: String(formData.get("license_url") ?? "").trim() || null,
      mime: file.type || "audio/wav",
      byte_size: bytes.byteLength,
      bytes: hexBytes(bytes),
      uploaded_by: gate.user.id,
    });
    if (error) return { error: "The sound could not be saved." };
  }
  touch();
  return { ok: true };
}

export async function saveSoundMapping(formData: FormData): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.guildId) return { error: gate.error ?? "Sign in first." };
  const cueType = String(formData.get("cue_type") ?? "") as CueType;
  const cueLabel = String(formData.get("cue_label") ?? "").trim();
  const assetId = String(formData.get("asset_id") ?? "");
  const assetIdB = String(formData.get("asset_id_b") ?? "");
  if (!["ambience", "music", "one-shot"].includes(cueType) || !cueLabel) return { error: "Choose a cue." };
  if (!assetId) {
    const { error } = await gate.supabase
      .from("dm_sound_mappings")
      .delete()
      .eq("guild_id", gate.guildId)
      .eq("cue_type", cueType)
      .eq("cue_key", normalizeCueName(cueLabel));
    if (error) return { error: "The mapping could not be cleared." };
    touch();
    return { ok: true };
  }
  if (!UUID.test(assetId) || (assetIdB && !UUID.test(assetIdB))) return { error: "Choose a sound." };
  if (cueType !== "ambience" && assetIdB) return { error: "Only ambience can use two files." };
  const { error } = await gate.supabase.from("dm_sound_mappings").upsert(
    {
      guild_id: gate.guildId,
      cue_type: cueType,
      cue_key: normalizeCueName(cueLabel),
      cue_label: cueLabel,
      asset_id: assetId,
      asset_id_b: cueType === "ambience" && UUID.test(assetIdB) ? assetIdB : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "guild_id,cue_type,cue_key" },
  );
  if (error) return { error: "The mapping could not be saved." };
  touch();
  return { ok: true };
}

export async function saveCombatTrack(formData: FormData): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.guildId) return { error: gate.error ?? "Sign in first." };
  const assetId = String(formData.get("asset_id") ?? "");
  const { error } = await gate.supabase.from("dm_sound_settings").upsert({
    guild_id: gate.guildId,
    combat_asset_id: UUID.test(assetId) ? assetId : null,
    updated_at: new Date().toISOString(),
  });
  if (error) return { error: "The combat track could not be saved." };
  touch();
  return { ok: true };
}

export async function loadStarterSounds(): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.guildId || !gate.user) return { error: gate.error ?? "Sign in first." };
  if (process.env.NODE_ENV === "production") return { error: "Starter tones are not available in production." };
  const ids = new Map<string, string>();
  for (const sound of STARTER_SOUNDS) {
    const { data: existing } = await gate.supabase
      .from("dm_sound_assets")
      .select("id")
      .eq("guild_id", gate.guildId)
      .eq("starter_key", sound.key)
      .maybeSingle();
    if (existing?.id) {
      ids.set(sound.key, existing.id);
      continue;
    }
    const bytes = readFileSync(path.join(process.cwd(), "src/fixtures/dm-sound", sound.file));
    const { data, error } = await gate.supabase
      .from("dm_sound_assets")
      .insert({
        guild_id: gate.guildId,
        title: sound.title,
        author: sound.author,
        source_url: null,
        license: sound.license,
        license_url: sound.licenseUrl,
        mime: "audio/wav",
        byte_size: bytes.byteLength,
        bytes: hexBytes(bytes),
        starter_key: sound.key,
        uploaded_by: gate.user.id,
      })
      .select("id")
      .single();
    if (error || !data) return { error: "The starter sounds could not be loaded." };
    ids.set(sound.key, data.id);
  }
  for (const sound of STARTER_SOUNDS) {
    if (!sound.cueType || !sound.cueLabel) continue;
    const assetId = ids.get(sound.key);
    if (!assetId) continue;
    await gate.supabase.from("dm_sound_mappings").upsert(
      {
        guild_id: gate.guildId,
        cue_type: sound.cueType,
        cue_key: normalizeCueName(sound.cueLabel),
        cue_label: sound.cueLabel,
        asset_id: assetId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "guild_id,cue_type,cue_key" },
    );
  }
  const combatId = ids.get("combat-drums");
  if (combatId) {
    await gate.supabase.from("dm_sound_settings").upsert({
      guild_id: gate.guildId,
      combat_asset_id: combatId,
      updated_at: new Date().toISOString(),
    });
  }
  touch();
  return { ok: true };
}
