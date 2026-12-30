"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireDashboardDm } from "@/lib/dm-dashboard/access";
import { parsePrepDocx } from "@/lib/dm-dashboard/parse";
import { unmatchedNames } from "@/lib/dm-dashboard/match";
import type { PrepSnapshot } from "@/lib/dm-dashboard/types";
import type { ActionResult } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function touch(sessionId?: string) {
  revalidatePath("/dm");
  revalidatePath("/dm/live");
  if (sessionId) revalidatePath(`/dm/live/${sessionId}`);
}

export async function previewPrepUpload(formData: FormData): Promise<
  ActionResult | { preview: PrepSnapshot; unmatched: string[]; hash: string; filename: string }
> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.guildId) return { error: gate.error ?? "Sign in first." };
  const file = formData.get("file");
  if (!(file instanceof File)) return { error: "Choose a Word file." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const parsed = parsePrepDocx(bytes);
  if (!parsed.ok) return { error: parsed.error };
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
  return {
    preview: parsed.snapshot,
    unmatched,
    hash: createHash("sha256").update(bytes).digest("hex"),
    filename: file.name || "prep.docx",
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
  const { data: existing } = await gate.supabase
    .from("dm_dashboard_versions")
    .select("id, version_number, status")
    .eq("session_id", sessionId)
    .order("version_number", { ascending: false });
  if ((existing ?? []).some((row) => row.version_number && false)) return { error: "Could not read versions." };
  const same = await gate.supabase.from("dm_dashboard_versions").select("id").eq("session_id", sessionId).eq("content_hash", hash).maybeSingle();
  if (same.data?.id) return { ok: true };
  const nextVersion = ((existing ?? [])[0]?.version_number ?? 0) + 1;
  const { data: live } = await gate.supabase.from("dm_dashboard_live").select("clock_started_at").eq("session_id", sessionId);
  const inPlay = (live ?? []).some((row) => row.clock_started_at);
  if (!inPlay) {
    await gate.supabase.from("dm_dashboard_versions").update({ status: "superseded" }).eq("session_id", sessionId).eq("status", "active");
  }
  const { error } = await gate.supabase.from("dm_dashboard_versions").insert({
    guild_id: gate.guildId,
    session_id: sessionId,
    version_number: nextVersion,
    status: inPlay ? "pending" : "active",
    filename: file.name || "prep.docx",
    content_hash: hash,
    original: `\\x${Buffer.from(bytes).toString("hex")}`,
    parsed: parsed.snapshot,
    warnings: parsed.snapshot.warnings,
    squad_ids: squadIds,
    imported_by: gate.user.id,
    source_doc_id: parsed.snapshot.sourceDocIds[0] ?? null,
  });
  if (error) return { error: "The prep could not be saved." };
  for (const squadId of squadIds) {
    await gate.supabase.from("dm_dashboard_live").upsert({
      session_id: sessionId,
      squad_id: squadId,
      guild_id: gate.guildId,
    });
  }
  touch(sessionId);
  return { ok: true };
}

export async function acceptPendingPrep(formData: FormData): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase) return { error: gate.error ?? "Sign in first." };
  const sessionId = String(formData.get("session_id") ?? "");
  const versionId = String(formData.get("version_id") ?? "");
  if (!UUID.test(sessionId) || !UUID.test(versionId)) return { error: "Choose the waiting prep." };
  await gate.supabase.from("dm_dashboard_versions").update({ status: "superseded" }).eq("session_id", sessionId).eq("status", "active");
  const { error } = await gate.supabase.from("dm_dashboard_versions").update({ status: "active" }).eq("id", versionId).eq("status", "pending");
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
  if (!UUID.test(sessionId) || !UUID.test(squadId) || !sceneId) return { error: "Choose a scene." };
  const { error } = await gate.supabase.from("dm_dashboard_live").upsert({
    session_id: sessionId,
    squad_id: squadId,
    guild_id: gate.guildId,
    current_scene_id: sceneId,
    updated_at: new Date().toISOString(),
  });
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
  if (!UUID.test(sessionId) || !UUID.test(squadId)) return { error: "Choose a table." };
  const { data: current } = await gate.supabase
    .from("dm_dashboard_live")
    .select("clock_started_at, clock_paused_at, clock_paused_ms, clock_running")
    .eq("session_id", sessionId)
    .eq("squad_id", squadId)
    .maybeSingle();
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    session_id: sessionId,
    squad_id: squadId,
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
  const { error } = await gate.supabase.from("dm_dashboard_live").upsert(patch);
  if (error) return { error: "The clock could not be saved." };
  touch(sessionId);
  return { ok: true };
}

export async function saveDashboardNote(formData: FormData): Promise<ActionResult> {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.user || !gate.guildId) return { error: gate.error ?? "Sign in first." };
  const sessionId = String(formData.get("session_id") ?? "");
  const sceneKey = String(formData.get("scene_id") ?? "");
  const body = String(formData.get("body") ?? "");
  const noteId = String(formData.get("note_id") ?? "");
  if (!UUID.test(sessionId) || !sceneKey) return { error: "Choose a scene." };
  if (noteId && UUID.test(noteId)) {
    const { error } = await gate.supabase.from("dm_notes").update({ body, updated_at: new Date().toISOString() }).eq("id", noteId);
    if (error) return { error: "The note could not be saved." };
  } else {
    const { error } = await gate.supabase.from("dm_notes").insert({
      guild_id: gate.guildId,
      session_id: sessionId,
      body: body || " ",
      created_by: gate.user.id,
      dashboard_scene_key: sceneKey,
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
  if (!UUID.test(factId) || !UUID.test(squadId)) return { error: "Choose a fact." };
  const { error } = await gate.supabase.rpc("dm_dashboard_reveal_fact", {
    p_fact_id: factId,
    p_squad_id: squadId,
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
