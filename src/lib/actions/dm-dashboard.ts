"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireDashboardDm } from "@/lib/dm-dashboard/access";
import { parsePrepDocx } from "@/lib/dm-dashboard/parse";
import { snapshotCues, unmappedCues } from "@/lib/dm-dashboard/cues";
import { unmatchedNames } from "@/lib/dm-dashboard/match";
import type { PrepSnapshot } from "@/lib/dm-dashboard/types";
import type { ActionResult } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function touch(sessionId?: string) {
  revalidatePath("/dm");
  revalidatePath("/dm/live");
  if (sessionId) revalidatePath(`/dm/live/${sessionId}`);
}

function prepDiff(previous: PrepSnapshot | null, next: PrepSnapshot): string[] {
  if (!previous) return ["No saved prep yet. This file would be the first version."];
  const lines: string[] = [];
  if (previous.header.title !== next.header.title) lines.push(`Title: ${previous.header.title} -> ${next.header.title}`);
  if (previous.header.startTime !== next.header.startTime) lines.push(`Start: ${previous.header.startTime ?? "blank"} -> ${next.header.startTime ?? "blank"}`);
  if (previous.scenes.length !== next.scenes.length) lines.push(`Scenes: ${previous.scenes.length} -> ${next.scenes.length}`);
  const prevTitles = previous.scenes.map((scene) => scene.title);
  const nextTitles = next.scenes.map((scene) => scene.title);
  for (const title of nextTitles) {
    if (!prevTitles.includes(title)) lines.push(`Added scene: ${title}`);
  }
  for (const title of prevTitles) {
    if (!nextTitles.includes(title)) lines.push(`Removed scene: ${title}`);
  }
  if (previous.beats.join("|") !== next.beats.join("|")) lines.push("Must-hit beats changed.");
  if (previous.loot.map((item) => item.item).join("|") !== next.loot.map((item) => item.item).join("|")) lines.push("Loot changed.");
  if (lines.length === 0) lines.push("No scene, beat, or loot changes.");
  return lines;
}

export async function previewPrepUpload(formData: FormData): Promise<
  ActionResult | { preview: PrepSnapshot; unmatched: string[]; hash: string; filename: string; diff: string[]; unmapped: string[] }
> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.guildId) return { error: gate.error ?? "Sign in first." };
  const file = formData.get("file");
  if (!(file instanceof File)) return { error: "Choose a Word file." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const parsed = parsePrepDocx(bytes);
  if (!parsed.ok) return { error: parsed.error };
  const sessionId = String(formData.get("session_id") ?? "");
  const [{ data: characters }, { data: npcs }, { data: places }] = await Promise.all([
    gate.supabase.from("characters").select("id, name").eq("guild_id", gate.guildId).is("archived_at", null),
    gate.supabase.from("glossary_entries").select("id, name").eq("guild_id", gate.guildId).eq("kind", "npc"),
    gate.supabase.from("glossary_entries").select("id, name").eq("guild_id", gate.guildId).eq("kind", "map-room"),
  ]);
  const unmatched = [
    ...unmatchedNames(parsed.snapshot.header.characters, (characters ?? []).map((row) => ({ id: row.id, name: row.name }))),
    ...unmatchedNames(
      parsed.snapshot.npcs.map((npc) => npc.name),
      (npcs ?? []).map((row) => ({ id: row.id, name: row.name })),
    ),
    ...unmatchedNames(
      parsed.snapshot.scenes.map((scene) => scene.where).filter((name): name is string => Boolean(name)),
      (places ?? []).map((row) => ({ id: row.id, name: row.name })),
    ),
  ];
  let previous: PrepSnapshot | null = null;
  if (UUID.test(sessionId)) {
    const { data: active } = await gate.supabase
      .from("dm_dashboard_versions")
      .select("parsed")
      .eq("session_id", sessionId)
      .eq("status", "active")
      .maybeSingle();
    previous = (active?.parsed as PrepSnapshot | undefined) ?? null;
  }
  const { data: mappings } = await gate.supabase.from("dm_sound_mappings").select("cue_type, cue_key").eq("guild_id", gate.guildId);
  const unmapped = unmappedCues(
    snapshotCues(parsed.snapshot),
    (mappings ?? []).map((row) => ({ type: row.cue_type, key: row.cue_key })),
  ).map((cue) => `${cue.type}: ${cue.name}`);
  return {
    preview: parsed.snapshot,
    unmatched,
    hash: createHash("sha256").update(bytes).digest("hex"),
    filename: file.name || "prep.docx",
    diff: prepDiff(previous, parsed.snapshot),
    unmapped,
  };
}

export async function savePrepUpload(formData: FormData): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.user || !gate.guildId) return { error: gate.error ?? "Sign in first." };
  const sessionId = String(formData.get("session_id") ?? "");
  const squadIds = String(formData.get("squad_ids") ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => UUID.test(item));
  const file = formData.get("file");
  if (!UUID.test(sessionId)) return { error: "Choose a session." };
  if (!(file instanceof File)) return { error: "Choose a Word file." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const parsed = parsePrepDocx(bytes);
  if (!parsed.ok) return { error: parsed.error };
  const hash = createHash("sha256").update(bytes).digest("hex");
  const { data, error } = await gate.supabase.rpc("dm_dashboard_save_prep", {
    p_session_id: sessionId,
    p_filename: file.name || "prep.docx",
    p_content_hash: hash,
    p_original_b64: Buffer.from(bytes).toString("base64"),
    p_parsed: parsed.snapshot,
    p_warnings: parsed.snapshot.warnings,
    p_squad_ids: squadIds,
    p_source_doc_id: parsed.snapshot.sourceDocIds[0] ?? null,
  });
  if (error) return { error: "The prep could not be saved." };
  const result = (data ?? {}) as { ok?: boolean; error?: string };
  if (result.ok === false) return { error: result.error ?? "The older file was not activated." };
  touch(sessionId);
  return { ok: true };
}

export async function assignInboxPrep(formData: FormData): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.guildId) return { error: gate.error ?? "Sign in first." };
  const inboxId = String(formData.get("inbox_id") ?? "");
  const sessionId = String(formData.get("session_id") ?? "");
  if (!UUID.test(inboxId) || !UUID.test(sessionId)) return { error: "Choose an inbox file and a session." };
  const { data: item } = await gate.supabase
    .from("dm_dashboard_inbox")
    .select("id, filename, original, parsed")
    .eq("id", inboxId)
    .maybeSingle();
  if (!item) return { error: "That inbox file is gone." };
  const parsed = item.parsed as PrepSnapshot | null;
  if (!parsed?.scenes?.length) return { error: "That inbox file has no readable scenes." };
  const original = item.original as string;
  const bytes = original.startsWith("\\x") ? Buffer.from(original.slice(2), "hex") : Buffer.from(original, "base64");
  const hash = createHash("sha256").update(bytes).digest("hex");
  const squadIds = String(formData.get("squad_ids") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => UUID.test(value));
  const { data, error } = await gate.supabase.rpc("dm_dashboard_save_prep", {
    p_session_id: sessionId,
    p_filename: item.filename,
    p_content_hash: hash,
    p_original_b64: bytes.toString("base64"),
    p_parsed: parsed,
    p_warnings: parsed.warnings ?? [],
    p_squad_ids: squadIds,
    p_source_doc_id: parsed.sourceDocIds?.[0] ?? null,
  });
  if (error) return { error: "The inbox file could not be assigned." };
  const result = (data ?? {}) as { ok?: boolean; error?: string };
  if (result.ok === false) return { error: result.error ?? "The older file was not activated." };
  await gate.supabase.from("dm_dashboard_inbox").delete().eq("id", inboxId);
  touch(sessionId);
  return { ok: true };
}

export async function acceptPendingPrep(formData: FormData): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase) return { error: gate.error ?? "Sign in first." };
  const sessionId = String(formData.get("session_id") ?? "");
  const versionId = String(formData.get("version_id") ?? "");
  if (!UUID.test(sessionId) || !UUID.test(versionId)) return { error: "Choose the waiting prep." };
  const { error } = await gate.supabase.rpc("dm_dashboard_activate_version", {
    p_session_id: sessionId,
    p_version_id: versionId,
  });
  if (error) return { error: "The waiting prep could not be accepted." };
  touch(sessionId);
  return { ok: true };
}

export async function saveLiveScene(formData: FormData): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.guildId) return { error: gate.error ?? "Sign in first." };
  const sessionId = String(formData.get("session_id") ?? "");
  const squadId = String(formData.get("squad_id") ?? "");
  const sceneId = String(formData.get("scene_id") ?? "");
  if (!UUID.test(sessionId) || !sceneId) return { error: "Choose a scene." };
  const tableId = UUID.test(squadId) ? squadId : null;
  const existing = tableId
    ? await gate.supabase.from("dm_dashboard_live").select("id").eq("session_id", sessionId).eq("squad_id", tableId).maybeSingle()
    : await gate.supabase.from("dm_dashboard_live").select("id").eq("session_id", sessionId).is("squad_id", null).maybeSingle();
  const patch = {
    session_id: sessionId,
    squad_id: tableId,
    guild_id: gate.guildId,
    current_scene_id: sceneId,
    updated_at: new Date().toISOString(),
  };
  const { error } = existing.data?.id
    ? await gate.supabase.from("dm_dashboard_live").update(patch).eq("id", existing.data.id)
    : await gate.supabase.from("dm_dashboard_live").insert(patch);
  if (error) return { error: "The scene could not be saved." };
  touch(sessionId);
  return { ok: true };
}

export async function saveLiveClock(formData: FormData): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.guildId) return { error: gate.error ?? "Sign in first." };
  const sessionId = String(formData.get("session_id") ?? "");
  const squadId = String(formData.get("squad_id") ?? "");
  const action = String(formData.get("clock") ?? "");
  if (!UUID.test(sessionId)) return { error: "Choose a table." };
  const tableId = UUID.test(squadId) ? squadId : null;
  const currentQuery = gate.supabase
    .from("dm_dashboard_live")
    .select("id, clock_started_at, clock_paused_at, clock_paused_ms, clock_running")
    .eq("session_id", sessionId);
  const { data: current } = tableId
    ? await currentQuery.eq("squad_id", tableId).maybeSingle()
    : await currentQuery.is("squad_id", null).maybeSingle();
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    session_id: sessionId,
    squad_id: tableId,
    guild_id: gate.guildId,
    updated_at: now,
  };
  if (action === "start") {
    patch.clock_started_at = current?.clock_started_at ?? now;
    patch.clock_running = true;
    patch.clock_paused_at = null;
  } else if (action === "pause") {
    patch.clock_running = false;
    patch.clock_paused_at = now;
  } else if (action === "resume") {
    const pausedAt = current?.clock_paused_at ? new Date(current.clock_paused_at).getTime() : Date.now();
    patch.clock_running = true;
    patch.clock_paused_at = null;
    patch.clock_paused_ms = Number(current?.clock_paused_ms ?? 0) + Math.max(0, Date.now() - pausedAt);
  } else {
    return { error: "Choose start, pause, or resume." };
  }
  const { error } = current?.id
    ? await gate.supabase.from("dm_dashboard_live").update(patch).eq("id", current.id)
    : await gate.supabase.from("dm_dashboard_live").insert(patch);
  if (error) return { error: "The clock could not be saved." };
  touch(sessionId);
  return { ok: true };
}

export async function saveDashboardNote(formData: FormData): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.user || !gate.guildId) return { error: gate.error ?? "Sign in first." };
  const sessionId = String(formData.get("session_id") ?? "");
  const sceneKey = String(formData.get("scene_id") ?? "");
  const squadId = String(formData.get("squad_id") ?? "");
  const body = String(formData.get("body") ?? "");
  const noteId = String(formData.get("note_id") ?? "");
  if (!UUID.test(sessionId) || !sceneKey) return { error: "Choose a scene." };
  const noteKey = `${UUID.test(squadId) ? squadId : "open"}:${sceneKey}`;
  if (noteId && UUID.test(noteId)) {
    const { error } = await gate.supabase.from("dm_notes").update({ body, updated_at: new Date().toISOString() }).eq("id", noteId);
    if (error) return { error: "The note could not be saved." };
  } else {
    const { error } = await gate.supabase.from("dm_notes").insert({
      guild_id: gate.guildId,
      session_id: sessionId,
      body: body || " ",
      created_by: gate.user.id,
      dashboard_scene_key: noteKey,
      squad_id: UUID.test(squadId) ? squadId : null,
    });
    if (error) return { error: "The note could not be saved." };
  }
  touch(sessionId);
  return { ok: true };
}

export async function saveSignoff(formData: FormData): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.user || !gate.guildId) return { error: gate.error ?? "Sign in first." };
  const sessionId = String(formData.get("session_id") ?? "");
  const itemKey = String(formData.get("item_key") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!UUID.test(sessionId) || !itemKey) return { error: "Choose an item." };
  if (!["approve", "reject", "hold"].includes(decision)) return { error: "Choose approve, reject, or hold." };
  const { error } = await gate.supabase.from("dm_dashboard_signoffs").upsert({
    guild_id: gate.guildId,
    session_id: sessionId,
    item_key: itemKey,
    decision,
    suggestion: String(formData.get("suggestion") ?? "") || null,
    why: String(formData.get("why") ?? "") || null,
    rebuttal: String(formData.get("rebuttal") ?? "") || null,
    mitigation: String(formData.get("mitigation") ?? "") || null,
    source: String(formData.get("source") ?? "") || null,
    reviewed_by: gate.user.id,
    reviewed_at: new Date().toISOString(),
  });
  if (error) return { error: "The decision could not be saved." };
  touch(sessionId);
  return { ok: true };
}

export async function prepareFact(formData: FormData): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.guildId) return { error: gate.error ?? "Sign in first." };
  const sessionId = String(formData.get("session_id") ?? "");
  const text = String(formData.get("player_text") ?? "").trim();
  const kind = String(formData.get("kind") ?? "truth");
  if (!UUID.test(sessionId) || !text) return { error: "Write the player-facing text." };
  const { error } = await gate.supabase.from("dm_dashboard_facts").insert({
    guild_id: gate.guildId,
    session_id: sessionId,
    scene_id: String(formData.get("scene_id") ?? "") || null,
    player_text: text,
    kind: ["truth", "rumor", "false"].includes(kind) ? kind : "truth",
    recipients: String(formData.get("recipients") ?? "attending"),
    approved: formData.get("approve") === "yes",
  });
  if (error) return { error: "The fact could not be saved." };
  touch(sessionId);
  return { ok: true };
}

export async function revealFact(formData: FormData): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase) return { error: gate.error ?? "Sign in first." };
  const factId = String(formData.get("fact_id") ?? "");
  const squadId = String(formData.get("squad_id") ?? "");
  const characterId = String(formData.get("character_id") ?? "");
  if (!UUID.test(factId)) return { error: "Choose a fact." };
  const { error } = await gate.supabase.rpc("dm_dashboard_reveal_fact", {
    p_fact_id: factId,
    p_squad_id: UUID.test(squadId) ? squadId : null,
    p_character_id: UUID.test(characterId) ? characterId : null,
  });
  if (error) return { error: error.message.replace(/^.*?:\s*/, "") || "The reveal did not save." };
  touch(String(formData.get("session_id") ?? ""));
  return { ok: true };
}

export async function attachNpcPortrait(formData: FormData): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.guildId) return { error: gate.error ?? "Sign in first." };
  const sessionId = String(formData.get("session_id") ?? "");
  const file = formData.get("portrait");
  const npcName = String(formData.get("npc_name") ?? "").trim();
  if (!(file instanceof File) || !npcName) return { error: "Choose a portrait." };
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return { error: "Use a JPEG, PNG, or WebP." };
  const bytes = Buffer.from(await file.arrayBuffer());
  const { error } = await gate.supabase.from("dm_dashboard_images").insert({
    guild_id: gate.guildId,
    session_id: UUID.test(sessionId) ? sessionId : null,
    npc_name: npcName,
    name: file.name || "portrait",
    mime: file.type,
    bytes: `\\x${bytes.toString("hex")}`,
  });
  if (error) return { error: "The portrait could not be saved." };
  touch(sessionId);
  return { ok: true };
}
