import { redirect } from "next/navigation";
import { LiveBoard } from "@/components/dm-dashboard/live-board";
import { Notice } from "@/components/ui";
import { roleMayOpen } from "@/lib/access";
import { signInHref } from "@/lib/auth-next";
import { loadViewer, setupMessage } from "@/lib/company";
import { hydrateSnapshotNpcs } from "@/lib/dm-dashboard/npc-panel";
import { parseNpcs } from "@/lib/dm-dashboard/parse";
import type { PrepSnapshot } from "@/lib/dm-dashboard/types";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function portraitBase64(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  if (value.startsWith("\\x")) return Buffer.from(value.slice(2), "hex").toString("base64");
  return value;
}

export default async function LiveSessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const viewer = await loadViewer();
  if (!viewer.userId) redirect(signInHref(`/dm/live/${sessionId}`));
  if (!roleMayOpen(viewer.role, "/dm/live")) redirect("/");
  const setup = setupMessage(viewer);
  const supabase = await createClient();
  if (setup || !supabase || !viewer.guildId) {
    return (
      <main id="main" className="page-pad">
        <Notice>{setup ?? "Join the company first."}</Notice>
      </main>
    );
  }
  const { data: session } = await supabase.from("sessions").select("id, title, session_date, squad_id").eq("id", sessionId).maybeSingle();
  if (!session) redirect("/dm/live");
  const [{ data: versions }, { data: live }, { data: squads }, { data: notes }, { data: facts }, { data: knowledge }, { data: attendance }, { data: characters }, { data: signoffs }, { data: queue }, { data: npcQueue }, { data: rewards }, { data: glossary }, { data: portraits }, { data: soundAssets }, { data: soundMappings }, { data: soundSettings }] =
    await Promise.all([
      supabase.from("dm_dashboard_versions").select("id, status, parsed, warnings, filename, version_number, squad_ids").eq("session_id", sessionId).order("version_number", { ascending: false }),
      supabase.from("dm_dashboard_live").select("*").eq("session_id", sessionId),
      supabase.from("squads").select("id, name").eq("guild_id", viewer.guildId),
      supabase.from("dm_notes").select("id, body, dashboard_scene_key, squad_id").eq("session_id", sessionId).not("dashboard_scene_key", "is", null),
      supabase.from("dm_dashboard_facts").select("*").eq("session_id", sessionId),
      supabase.from("dm_dashboard_knowledge").select("*").eq("session_id", sessionId),
      supabase.from("session_attendance").select("character_id").eq("session_id", sessionId),
      supabase.from("characters").select("id, name, squad_id").eq("guild_id", viewer.guildId).is("archived_at", null),
      supabase.from("dm_dashboard_signoffs").select("item_key, decision").eq("session_id", sessionId),
      supabase.from("story_review_queue").select("id, status, proposed").eq("session_id", sessionId).eq("status", "pending"),
      supabase.from("character_npcs").select("id, name, status").eq("status", "pending"),
      supabase.from("goal_rewards").select("id, status, story_reward").eq("status", "ready"),
      supabase.from("glossary_entries").select("id, name, slug, kind, summary, dm_only").eq("guild_id", viewer.guildId),
      supabase.from("dm_dashboard_images").select("npc_name, mime, bytes").eq("session_id", sessionId),
      supabase.from("dm_sound_assets").select("id, title, author, license, license_url, source_url").eq("guild_id", viewer.guildId).order("title"),
      supabase.from("dm_sound_mappings").select("cue_type, cue_key, cue_label, asset_id, asset_id_b").eq("guild_id", viewer.guildId),
      supabase.from("dm_sound_settings").select("combat_asset_id").eq("guild_id", viewer.guildId).maybeSingle(),
    ]);
  const active = (versions ?? []).find((row) => row.status === "active");
  const pending = (versions ?? []).find((row) => row.status === "pending");
  if (!active) {
    return (
      <main id="main" className="page-pad dm-live-shell">
        <h1 className="mt-4 text-4xl">{session.title}</h1>
        <p>No prep is saved for this session yet.</p>
      </main>
    );
  }
  const snapshot = hydrateSnapshotNpcs(active.parsed as PrepSnapshot, (paragraphs) => parseNpcs(paragraphs, []));
  const dossiers = glossary?.length
    ? (
        await supabase
          .from("glossary_dossiers")
          .select("entry_id, looks, voice, personality, encounters, secrets, banter, dm_only")
          .in(
            "entry_id",
            glossary.map((row) => row.id),
          )
      ).data
    : [];
  return (
    <LiveBoard
      session={{ id: session.id, title: session.title }}
      snapshot={snapshot}
      pending={pending ? { id: pending.id, filename: pending.filename } : null}
      live={(live ?? []).map((row) => ({
        squadId: row.squad_id,
        sceneId: row.current_scene_id,
        startedAt: row.clock_started_at,
        pausedAt: row.clock_paused_at,
        pausedMs: Number(row.clock_paused_ms ?? 0),
        running: Boolean(row.clock_running),
      }))}
      squads={(squads ?? []).map((squad) => ({ id: squad.id, name: squad.name }))}
      notes={(notes ?? []).map((note) => ({ id: note.id, body: note.body, sceneId: note.dashboard_scene_key, squadId: note.squad_id }))}
      sessionSquadIds={
        active.squad_ids?.length
          ? active.squad_ids
          : session.squad_id
            ? [session.squad_id]
            : []
      }
      allowStarterSounds={process.env.NODE_ENV !== "production"}
      savedPortraits={(portraits ?? [])
        .filter((row) => row.npc_name)
        .map((row) => ({
          npcName: row.npc_name as string,
          mime: row.mime,
          bytesBase64: portraitBase64(row.bytes),
        }))}
      facts={(facts ?? []).map((fact) => ({
        id: fact.id,
        text: fact.player_text,
        kind: fact.kind,
        approved: fact.approved,
        sceneId: fact.scene_id,
      }))}
      knowledge={(knowledge ?? []).map((row) => ({
        characterId: row.character_id,
        wording: row.wording,
        kind: row.kind,
        sceneId: row.scene_id,
        learnedAt: row.learned_at,
      }))}
      attendance={(attendance ?? []).map((row) => row.character_id)}
      characters={(characters ?? []).map((row) => ({ id: row.id, name: row.name, squadId: row.squad_id }))}
      signoffs={(signoffs ?? []).map((row) => ({ key: row.item_key, decision: row.decision }))}
      queue={[
        ...(queue ?? []).map((row) => ({ key: `story:${row.id}`, title: "Story review item", source: "story_review_queue" })),
        ...(npcQueue ?? []).map((row) => ({ key: `npc:${row.id}`, title: row.name, source: "character_npcs" })),
        ...(rewards ?? []).map((row) => ({ key: `reward:${row.id}`, title: "Goal reward ready", source: "goal_rewards" })),
      ]}
      soundAssets={(soundAssets ?? []).map((asset) => ({
        id: asset.id,
        title: asset.title,
        author: asset.author,
        license: asset.license,
        licenseUrl: asset.license_url,
        sourceUrl: asset.source_url,
      }))}
      soundMappings={(soundMappings ?? []).map((mapping) => ({
        type: mapping.cue_type,
        key: mapping.cue_key,
        label: mapping.cue_label,
        assetId: mapping.asset_id,
        assetIdB: mapping.asset_id_b,
      }))}
      combatAssetId={soundSettings?.combat_asset_id ?? null}
      dossiers={(glossary ?? []).map((entry) => {
        const dossier = (dossiers ?? []).find((row) => row.entry_id === entry.id);
        return {
          name: entry.name,
          slug: entry.slug,
          kind: entry.kind,
          summary: entry.summary,
          dmOnly: entry.dm_only !== false || dossier?.dm_only !== false,
          looks: dossier?.looks ?? "",
          voice: dossier?.voice ?? "",
          personality: dossier?.personality ?? "",
          encounters: dossier?.encounters ?? "",
          secrets: dossier?.secrets ?? "",
          banter: Array.isArray(dossier?.banter) ? dossier.banter.join("\n") : "",
        };
      })}
    />
  );
}
