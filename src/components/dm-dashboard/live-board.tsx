"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { RichText } from "@/components/dm-dashboard/rich-text";
import { Soundboard, type SavedMapping, type SoundAsset } from "@/components/dm-dashboard/soundboard";
import {
  acceptPendingPrep,
  attachNpcPortrait,
  prepareFact,
  revealFact,
  saveDashboardNote,
  saveLiveClock,
  saveLiveScene,
  saveSignoff,
} from "@/lib/actions/dm-dashboard";
import { actualStartMinutes, elapsedPlayMinutes, paceForScene, parseClockMinutes, shiftClockLabel } from "@/lib/dm-dashboard/clock";
import { isSceneHeaderParagraph } from "@/lib/dm-dashboard/parse";
import {
  findNpc,
  firstPortrait,
  linkableNpcNames,
  matchGlossary,
  npcNames,
  prepPanelLines,
  scenesForNpc,
  splitPeople,
  storyPanelLines,
  type GlossaryPanelRow,
} from "@/lib/dm-dashboard/npc-panel";
import type { PrepNpc, PrepScene, PrepSnapshot } from "@/lib/dm-dashboard/types";

type LiveRow = {
  squadId: string | null;
  sceneId: string | null;
  startedAt: string | null;
  pausedAt: string | null;
  pausedMs: number;
  running: boolean;
};

export function LiveBoard(props: {
  session: { id: string; title: string };
  snapshot: PrepSnapshot;
  pending: { id: string; filename: string } | null;
  live: LiveRow[];
  squads: { id: string; name: string }[];
  notes: { id: string; body: string; sceneId: string | null; squadId: string | null }[];
  sessionSquadIds: string[];
  savedPortraits: { npcName: string; mime: string; bytesBase64: string }[];
  facts: { id: string; text: string; kind: string; approved: boolean; sceneId: string | null }[];
  knowledge: { characterId: string; wording: string; kind: string; sceneId: string | null; learnedAt: string }[];
  attendance: string[];
  characters: { id: string; name: string; squadId: string | null }[];
  signoffs: { key: string; decision: string }[];
  queue: { key: string; title: string; source: string }[];
  dossiers: GlossaryPanelRow[];
  soundAssets: SoundAsset[];
  soundMappings: SavedMapping[];
  combatAssetId: string | null;
  allowStarterSounds: boolean;
}) {
  const tables = props.squads.filter((squad) => props.sessionSquadIds.includes(squad.id));
  const [squadId, setSquadId] = useState(tables[0]?.id ?? "");
  const live = props.live.find((row) => (squadId ? row.squadId === squadId : row.squadId == null));
  const [sceneId, setSceneId] = useState(live?.sceneId ?? props.snapshot.scenes[0]?.id ?? "");
  const [hidden, setHidden] = useState(false);
  const [drawer, setDrawer] = useState<PrepNpc | null>(null);
  const [openTab, setOpenTab] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [noteStatus, setNoteStatus] = useState("Saved");
  const [now, setNow] = useState(Date.now());
  const scene = props.snapshot.scenes.find((item) => item.id === sceneId) ?? props.snapshot.scenes[0];
  const sceneIndex = props.snapshot.scenes.findIndex((item) => item.id === scene?.id);
  const plannedStart = parseClockMinutes(props.snapshot.header.startTime);
  const actualMinutes = live?.startedAt ? actualStartMinutes(new Date(live.startedAt).getTime()) : null;
  const elapsed = elapsedPlayMinutes(
    {
      plannedStartMinutes: plannedStart,
      actualStartMs: live?.startedAt ? new Date(live.startedAt).getTime() : null,
      pausedAtMs: live?.pausedAt ? new Date(live.pausedAt).getTime() : null,
      pausedMs: live?.pausedMs ?? 0,
      running: Boolean(live?.running),
    },
    now,
  );
  const pace = scene ? paceForScene(elapsed, scene) : "unknown";
  const noteKey = scene ? `${squadId || "open"}:${scene.id}` : "";
  const currentNote = props.notes.find((item) => item.sceneId === noteKey || item.sceneId === scene?.id);

  useEffect(() => {
    setNote(currentNote?.body ?? "");
  }, [currentNote?.body, scene?.id, squadId]);

  useEffect(() => {
    if (!focusId) return;
    document.getElementById(focusId)?.scrollIntoView({ block: "center" });
  }, [focusId, openTab, sceneId, drawer]);

  useEffect(() => {
    document.body.classList.toggle("dm-live-privacy", hidden);
    if (hidden) document.title = "EMC";
    return () => document.body.classList.remove("dm-live-privacy");
  }, [hidden]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey && event.key.toLowerCase() === "h") {
        event.preventDefault();
        setHidden(true);
        document.title = "EMC";
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    if (!scene) return;
    const handle = window.setTimeout(async () => {
      if (note === (currentNote?.body ?? "")) return;
      setNoteStatus("Saving");
      const data = new FormData();
      data.set("session_id", props.session.id);
      data.set("scene_id", scene.id);
      data.set("squad_id", squadId);
      data.set("body", note);
      if (currentNote?.id) data.set("note_id", currentNote.id);
      const result = await saveDashboardNote(data);
      setNoteStatus("error" in result ? "Could not save. Your text is still here." : "Saved");
    }, 400);
    return () => window.clearTimeout(handle);
  }, [note, scene, currentNote?.body, currentNote?.id, props.session.id, squadId]);

  const queue = useMemo(() => {
    const items = [
      ...props.snapshot.signoffs.map((item) => ({
        key: `signoff:${item.title}`,
        title: item.title,
        suggestion: item.suggestion ?? "Hold this until the table decides.",
        why: item.why ?? "The prep asks for a sign-off.",
        rebuttal: item.rebuttal ?? "The table may already have settled it.",
        mitigation: item.mitigation ?? "Record the decision and keep the original wording.",
        source: "prep sign-off",
      })),
      ...props.snapshot.flags.filter((flag) => !flag.resolved).map((flag) => ({
        key: flag.text,
        title: flag.text,
        suggestion: props.snapshot.signoffs[0]?.suggestion ?? "Hold this until the table decides.",
        why: "This flag is still open in the prep.",
        rebuttal: "The table may already have settled it.",
        mitigation: "Record the decision and keep the original wording.",
        source: "prep flag",
      })),
      ...props.snapshot.proposed.map((text) => ({
        key: text,
        title: text,
        suggestion: "Keep this labeled PROPOSED for this session only.",
        why: "Approving prep does not make canon.",
        rebuttal: "The table may ignore the proposal.",
        mitigation: "Leave the original document unchanged.",
        source: "PROPOSED",
      })),
      ...props.snapshot.conflicts.map((text) => ({
        key: text,
        title: text,
        suggestion: "Show every source. Do not pick one automatically.",
        why: "The prep names conflicting sources.",
        rebuttal: "One source may be newer, but that is not stated.",
        mitigation: "Ask the table or leave both visible.",
        source: "conflict",
      })),
      ...props.snapshot.warnings.slice(0, 6).map((warning) => ({
        key: warning.message,
        title: warning.message,
        suggestion: "Leave the gap blank.",
        why: "The dashboard invents nothing.",
        rebuttal: "The missing field may not matter tonight.",
        mitigation: "Fill it at the table if needed.",
        source: "warning",
      })),
      ...props.queue.map((item) => ({
        key: item.key,
        title: item.title,
        suggestion: "Use the existing approval path for this queue.",
        why: "This item was already waiting in a staff queue.",
        rebuttal: "It may belong to another session.",
        mitigation: "Hold it if it is not needed for the current scene.",
        source: item.source,
      })),
    ];
    return items.filter((item) => !props.signoffs.some((row) => row.key === item.key && row.decision !== "hold")).slice(0, 3);
  }, [props]);

  async function go(nextId: string) {
    setSceneId(nextId);
    setOpenTab(null);
    const data = new FormData();
    data.set("session_id", props.session.id);
    data.set("squad_id", squadId);
    data.set("scene_id", nextId);
    await saveLiveScene(data);
  }

  function openInternal(id: string) {
    const sceneTarget = props.snapshot.scenes.find((item) => item.id === id || item.paragraphs.some((paragraph) => paragraph.id === id || paragraph.bookmark === id));
    if (sceneTarget) {
      void go(sceneTarget.id);
      setFocusId(id);
      return;
    }
    const npc = props.snapshot.npcs.find(
      (item) =>
        item.id === id ||
        item.paragraphs.some((paragraph) => paragraph.id === id || paragraph.bookmark === id) ||
        item.statBlocks.some((block) => block.id === id || block.paragraphs.some((paragraph) => paragraph.id === id || paragraph.bookmark === id)),
    );
    if (npc) {
      setDrawer(npc);
      setFocusId(id);
      return;
    }
    const tab = props.snapshot.tabs.find((item) => item.id === id || item.paragraphs.some((paragraph) => paragraph.id === id || paragraph.bookmark === id));
    if (tab) {
      setOpenTab(tab.id);
      setFocusId(id);
    }
  }

  const soundboard = (
    <Soundboard
      scene={scene}
      squadId={squadId}
      hidden={hidden}
      assets={props.soundAssets}
      mappings={props.soundMappings}
      combatAssetId={props.combatAssetId}
      allowStarterSounds={props.allowStarterSounds}
    />
  );

  if (hidden) {
    return (
      <main id="main" className="dm-live-hidden">
        <div aria-hidden="true">
          <p>Screen hidden.</p>
        </div>
        {soundboard}
        <button type="button" onClick={() => setHidden(false)}>
          Show dashboard
        </button>
      </main>
    );
  }

  const sceneImage = props.snapshot.images.find(
    (image) => scene?.imageIds.includes(image.id) || scene?.imageIds.includes(`media/${image.name}`) || scene?.imageIds.includes(image.name),
  );
  const readAloud = scene?.paragraphs.filter((paragraph) => paragraph.kind === "read-aloud") ?? [];
  const prose = scene?.paragraphs.filter((paragraph) => !isSceneHeaderParagraph(paragraph) && paragraph.kind !== "environment") ?? [];
  const npcButtons = linkableNpcNames(props.snapshot.npcs);

  return (
    <main id="main" className="dm-live-shell">
      <header className="dm-live-top">
        <div>
          <Link href="/dm/live">Live session</Link>
          <h1>{props.session.title}</h1>
          <p className="text-mute">2024 rules. DM only.</p>
        </div>
        <button type="button" onClick={() => { setHidden(true); document.title = "EMC"; }}>
          Hide
        </button>
      </header>
      {soundboard}
      {props.pending ? (
        <form
          className="notice"
          action={async (formData) => {
            await acceptPendingPrep(formData);
            window.location.reload();
          }}
        >
          <input type="hidden" name="session_id" value={props.session.id} />
          <input type="hidden" name="version_id" value={props.pending.id} />
          <p>A new locked prep is waiting: {props.pending.filename}</p>
          <button type="submit">Accept new prep</button>
        </form>
      ) : null}
      <div className="dm-live-bar">
        <label>
          Scene
          <select value={scene?.id} onChange={(event) => go(event.target.value)}>
            {props.snapshot.scenes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.stableId ? `${item.stableId} · ` : ""}
                {item.title}
              </option>
            ))}
          </select>
        </label>
        {tables.length > 0 ? (
          <label>
            Table
            <select
              value={squadId}
              onChange={(event) => {
                const next = event.target.value;
                setSquadId(next);
                const row = props.live.find((item) => item.squadId === next);
                setSceneId(row?.sceneId ?? props.snapshot.scenes[0]?.id ?? "");
              }}
            >
              {tables.map((squad) => (
                <option key={squad.id} value={squad.id}>
                  {squad.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <p>
          Clock: {live?.running ? "running" : live?.startedAt ? "paused" : "not started"}
          {elapsed != null ? ` · ${elapsed} min` : ""}
          {` · ${pace}`}
        </p>
        <form
          action={async (formData) => {
            await saveLiveClock(formData);
          }}
        >
          <input type="hidden" name="session_id" value={props.session.id} />
          <input type="hidden" name="squad_id" value={squadId} />
          <button name="clock" value={live?.startedAt ? (live.running ? "pause" : "resume") : "start"}>
            {live?.startedAt ? (live.running ? "Pause" : "Resume") : "Start play"}
          </button>
        </form>
      </div>
      <p className="dm-live-beats">Must-hit: {props.snapshot.beats.join(" · ") || "None listed"}</p>
      {pace === "behind" ? (
        <section className="card">
          <h2>Behind</h2>
          {props.snapshot.trimCues.map((cue) => (
            <p key={cue}>{cue}</p>
          ))}
          {props.snapshot.neverCut.map((item) => (
            <p key={item}>Never cut: {item}</p>
          ))}
        </section>
      ) : null}
      {scene ? (
        <article className="dm-live-scene">
          {sceneImage ? (
            // Private prep image, served from the parsed snapshot.
            // eslint-disable-next-line @next/next/no-img-element
            <img alt="" src={`data:${sceneImage.mime};base64,${sceneImage.bytesBase64}`} />
          ) : null}
          <h2>{scene.title}</h2>
          <p>
            {scene.stableId ? `${scene.stableId} · ` : ""}
            {scene.plannedMinutes != null ? `${scene.plannedMinutes} min · ` : ""}
            {scene.priority ?? ""}
          </p>
          <p>{shiftClockLabel(scene.clockLabel, plannedStart, actualMinutes) ?? scene.clockLabel}</p>
          <SceneHeader
            scene={scene}
            npcs={props.snapshot.npcs}
            onNpc={(npc) => setDrawer(npc)}
          />
          {readAloud.length ? <RichText paragraphs={readAloud} onInternal={openInternal} npcNames={npcButtons} onNpcName={(name) => { const npc = findNpc(props.snapshot.npcs, name); if (npc) setDrawer(npc); }} /> : null}
          {scene.checks.map((check) => (
            <p key={check.source}>
              Check: {check.skill ?? "skill blank"} DC {check.dc ?? "blank"}
              {check.success ? ` · Success: ${check.success}` : ""}
              {check.fail ? ` · Fail: ${check.fail}` : ""}
            </p>
          ))}
          {scene.encounter && !/^none\b/i.test(scene.encounter)
            ? props.snapshot.npcs
                .flatMap((npc) => npc.statBlocks)
                .filter((block) => scene.encounter && block.title.toLowerCase().includes(scene.encounter.toLowerCase()))
                .map((block) => (
                  <button key={block.id} type="button" onClick={() => setDrawer(props.snapshot.npcs.find((npc) => npc.statBlocks.some((item) => item.id === block.id)) ?? null)}>
                    {block.title}
                  </button>
                ))
            : null}
          <RichText
            paragraphs={prose}
            onInternal={openInternal}
            npcNames={npcButtons}
            onNpcName={(name) => {
              const npc = findNpc(props.snapshot.npcs, name);
              if (npc) setDrawer(npc);
            }}
          />
          <div className="dm-live-nav">
            <button type="button" disabled={sceneIndex <= 0} onClick={() => go(props.snapshot.scenes[sceneIndex - 1].id)}>
              Previous
            </button>
            <button type="button" disabled={sceneIndex >= props.snapshot.scenes.length - 1} onClick={() => go(props.snapshot.scenes[sceneIndex + 1].id)}>
              Next
            </button>
          </div>
        </article>
      ) : null}
      <section className="card">
        <h2>Quick notes</h2>
        <textarea value={note} onChange={(event) => setNote(event.target.value)} />
        <p className="text-mute">{noteStatus}</p>
      </section>
      <section className="card">
        <h2>Sign-off</h2>
        {queue.map((item) => (
          <article key={item.key} className="mt-2">
            <p>{item.title}</p>
            <p>Suggestion: {item.suggestion}</p>
            <p>Why: {item.why}</p>
            <p>Best rebuttal: {item.rebuttal}</p>
            <p>Mitigation: {item.mitigation}</p>
            <form
              className="dm-live-nav"
              action={async (formData) => {
                await saveSignoff(formData);
              }}
            >
              <input type="hidden" name="session_id" value={props.session.id} />
              <input type="hidden" name="item_key" value={item.key} />
              <input type="hidden" name="suggestion" value={item.suggestion} />
              <input type="hidden" name="why" value={item.why} />
              <input type="hidden" name="rebuttal" value={item.rebuttal} />
              <input type="hidden" name="mitigation" value={item.mitigation} />
              <input type="hidden" name="source" value={item.source} />
              <button name="decision" value="approve">Approve</button>
              <button name="decision" value="reject" className="secondary">Reject</button>
              <button name="decision" value="hold" className="secondary">Hold</button>
            </form>
          </article>
        ))}
      </section>
      <section className="card">
        <h2>Player knowledge</h2>
        {props.characters
          .filter((person) => !squadId || person.squadId === squadId)
          .map((person) => (
            <article key={person.id}>
              <h3>{person.name}</h3>
              {props.knowledge
                .filter((row) => row.characterId === person.id)
                .map((row) => (
                  <p key={row.learnedAt}>
                    {row.kind}: {row.wording} · {row.sceneId ?? "scene"} · {row.learnedAt}
                  </p>
                ))}
            </article>
          ))}
        {scene?.reveals.map((reveal) => (
          <p key={reveal.text}>
            Suggested {reveal.kind}: {reveal.text} · {reveal.recipients} · unverified
          </p>
        ))}
        <form
          action={async (formData) => {
            formData.set("session_id", props.session.id);
            formData.set("scene_id", scene?.id ?? "");
            await prepareFact(formData);
            window.location.reload();
          }}
        >
          <textarea name="player_text" placeholder="Player-safe fact" defaultValue={scene?.reveals[0]?.text ?? ""} />
          <select name="kind" defaultValue={scene?.reveals[0]?.kind === "unknown" ? "truth" : (scene?.reveals[0]?.kind ?? "truth")}>
            <option value="truth">Truth</option>
            <option value="rumor">Rumor</option>
            <option value="false">False belief</option>
          </select>
          <button name="approve" value="yes">Preview and approve text</button>
        </form>
        {props.facts.filter((fact) => fact.approved).map((fact) => (
          <form
            key={fact.id}
            action={async (formData) => {
              await revealFact(formData);
            }}
          >
            <input type="hidden" name="session_id" value={props.session.id} />
            <input type="hidden" name="fact_id" value={fact.id} />
            <input type="hidden" name="squad_id" value={squadId} />
            <p>Ready to reveal: {fact.text}</p>
            <button type="submit">Reveal to attending characters</button>
            {props.characters
              .filter((person) => (!squadId || person.squadId === squadId) && props.attendance.includes(person.id))
              .map((person) => (
                <button key={person.id} type="submit" name="character_id" value={person.id} className="secondary">
                  Reveal to {person.name}
                </button>
              ))}
          </form>
        ))}
      </section>
      <section className="card">
        <h2>Loot</h2>
        {props.snapshot.loot.length === 0 ? <p className="text-mute">No loot listed.</p> : null}
        {props.snapshot.loot.map((item) => (
          <p key={`${item.item}:${item.holder ?? ""}`}>
            {item.item}
            {item.holder ? ` · ${item.holder}` : ""}
          </p>
        ))}
      </section>
      <section className="card">
        <div className="dm-live-nav">
          {props.snapshot.tabs
            .filter((tab) => tab.kind !== "flow")
            .map((tab) => (
              <button key={tab.id} type="button" className={openTab === tab.id ? "" : "secondary"} onClick={() => setOpenTab(tab.id)}>
                {tab.kind === "knowledge" ? "DM Knowledge" : tab.kind === "unknown" ? tab.title : tab.title}
              </button>
            ))}
        </div>
        {props.snapshot.tabs
          .filter((tab) => tab.kind !== "flow" && (openTab == null ? tab.kind === "knowledge" || tab.kind === "unknown" || tab.kind === "sheet" || tab.kind === "history" || tab.kind === "npcs" : tab.id === openTab || tab.kind === "sheet" || tab.kind === "history"))
          .map((tab) => (
            <article key={tab.id} id={tab.id}>
              <h2>{tab.kind === "knowledge" ? "DM Knowledge" : tab.title}</h2>
              {tab.kind === "history" ? <p className="text-mute">Read-only history. Not planned prep.</p> : null}
              <RichText
                paragraphs={tab.paragraphs}
                onInternal={openInternal}
                npcNames={npcButtons}
                onNpcName={(name) => {
                  const npc = findNpc(props.snapshot.npcs, name);
                  if (npc) setDrawer(npc);
                }}
              />
            </article>
          ))}
      </section>
      {drawer ? (
        <aside className="dm-live-drawer">
          <button type="button" className="secondary dm-live-close" onClick={() => setDrawer(null)}>
            Close
          </button>
          <NpcPortrait
            npc={drawer}
            saved={props.savedPortraits}
            images={props.snapshot.images}
          />
          <h2>{drawer.role && /partner|\&/i.test(drawer.role) ? `${drawer.name} and ${drawer.role}` : drawer.name}</h2>
          {drawer.status?.length ? (
            <p className="dm-live-status">
              {drawer.status.map((tag) => (
                <span key={tag} className="dm-live-badge">
                  {tag}
                </span>
              ))}
            </p>
          ) : null}
          {drawer.role ? <LabeledValue label="Role" value={drawer.role} /> : null}
          {prepPanelLines(drawer).map((line) => (
            <LabeledValue key={line.label} label={line.label} value={line.value} />
          ))}
          {drawer.secrets.map((secret) => (
            <p key={secret}>{secret}</p>
          ))}
          <section className="dm-live-story">
            <h3>Story role</h3>
            {scenesForNpc(drawer, props.snapshot.scenes, props.snapshot.npcs).map((item) => (
              <p key={item.id}>
                <button
                  type="button"
                  className="dm-live-chip"
                  style={{ color: "#8cb4ff" }}
                  onClick={() => {
                    setDrawer(null);
                    void go(item.id);
                  }}
                >
                  {item.title}
                </button>
              </p>
            ))}
            {drawer.storyRole ? <LabeledValue label="Story Role" value={drawer.storyRole} /> : null}
          </section>
          {drawer.canonTies ? <LabeledValue label="Canon Ties" value={drawer.canonTies} /> : null}
          {storyPanelLines(drawer, matchGlossary(drawer, props.dossiers))
            .filter((line) => line.label !== "Canon Ties" && line.label !== "Story Role")
            .map((line) => (
              <LabeledValue key={line.label} label={line.label} value={line.value} />
            ))}
          {drawer.statBlocks.map((block) => (
            <RichText key={block.id} paragraphs={block.paragraphs} onInternal={openInternal} />
          ))}
          <form
            className="dm-live-portrait-form"
            action={async (formData) => {
              await attachNpcPortrait(formData);
            }}
          >
            <input type="hidden" name="session_id" value={props.session.id} />
            <input type="hidden" name="npc_name" value={drawer.name} />
            <label className="button dm-live-portrait-button">
              Add portrait
              <input
                type="file"
                name="portrait"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => event.currentTarget.form?.requestSubmit()}
              />
            </label>
          </form>
        </aside>
      ) : null}
    </main>
  );
}

function SceneHeader({
  scene,
  npcs,
  onNpc,
}: {
  scene: PrepScene;
  npcs: PrepNpc[];
  onNpc: (npc: PrepNpc) => void;
}) {
  const rows: { label: string; value: string; people?: boolean }[] = [
    { label: "Scene ID", value: scene.stableId ?? "" },
    { label: "Planned minutes", value: scene.plannedMinutes != null ? String(scene.plannedMinutes) : "" },
    { label: "Priority", value: scene.priority ?? "" },
    { label: "Trim", value: scene.trim ?? "" },
    { label: "Where", value: scene.where ?? "" },
    { label: "Who", value: scene.who ?? "", people: true },
    { label: "Encounter", value: scene.encounter ?? "" },
    { label: "From", value: scene.from ?? "" },
    { label: "Next", value: scene.next ?? "" },
    { label: "Nova Board", value: scene.nova ?? "" },
    { label: "Music", value: scene.music ?? "" },
    { label: "One-shots", value: scene.oneShots ?? "" },
    { label: "NPCs", value: scene.npcs.join(", "), people: true },
    { label: "Stat blocks", value: scene.statBlocks.join(", "), people: true },
    { label: "Maps", value: scene.maps.join(", ") },
    { label: "Handouts", value: scene.handouts.join(", ") },
    { label: "Environment", value: scene.environment ?? "" },
    { label: "People in the room", value: scene.people ?? "", people: true },
  ].filter((row) => row.value.trim());
  return (
    <div className="dm-live-header">
      {rows.map((row) => (
        <div key={row.label} className="dm-live-field">
          <span className="dm-live-k">{row.label}</span>
          <span className="dm-live-v">
            {row.people ? <PeopleNames value={row.value} npcs={npcs} onNpc={onNpc} /> : row.value}
          </span>
        </div>
      ))}
    </div>
  );
}

function LabeledValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="dm-live-field">
      <span className="dm-live-k">{label}</span>
      <span className="dm-live-v">{value}</span>
    </div>
  );
}

function PeopleNames({
  value,
  npcs,
  onNpc,
}: {
  value: string;
  npcs: PrepNpc[];
  onNpc: (npc: PrepNpc) => void;
}) {
  const parts = splitPeople(value);
  return (
    <span className="dm-live-names">
      {parts.map((part, partIndex) => {
        const exact = findNpc(npcs, part);
        const node = exact ? (
          <button type="button" className="dm-live-chip" onClick={() => onNpc(exact)}>
            {part}
          </button>
        ) : (
          <MentionText text={part} npcs={npcs} onNpc={onNpc} />
        );
        return (
          <span key={`${part}-${partIndex}`}>
            {partIndex > 0 ? <span className="dm-live-sep">, </span> : null}
            {node}
          </span>
        );
      })}
    </span>
  );
}

function MentionText({
  text,
  npcs,
  onNpc,
}: {
  text: string;
  npcs: PrepNpc[];
  onNpc: (npc: PrepNpc) => void;
}) {
  const mentioned = linkableNpcNames(npcs).sort((a, b) => b.length - a.length);
  if (mentioned.length === 0) return <>{text}</>;
  const pattern = new RegExp(`(${mentioned.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  const pieces = text.split(pattern);
  const nodes = [];
  let previousWasName = false;
  for (let index = 0; index < pieces.length; index += 1) {
    const piece = pieces[index] ?? "";
    const npc = findNpc(npcs, piece);
    if (npc) {
      if (previousWasName) nodes.push(<span key={`sep-${index}`} className="dm-live-sep">, </span>);
      nodes.push(
        <button key={`${piece}-${index}`} type="button" className="dm-live-chip" onClick={() => onNpc(npc)}>
          {piece}
        </button>,
      );
      previousWasName = true;
      continue;
    }
    if (!piece) continue;
    if (previousWasName && piece.trim() === "") continue;
    nodes.push(<span key={`${piece}-${index}`}>{piece}</span>);
    previousWasName = false;
  }
  return <>{nodes}</>;
}

function NpcPortrait({
  npc,
  saved,
  images,
}: {
  npc: PrepNpc;
  saved: { npcName: string; mime: string; bytesBase64: string }[];
  images: PrepSnapshot["images"];
}) {
  const names = npcNames(npc).map((name) => name.toLowerCase());
  const savedImage = saved.find((image) => names.includes(image.npcName.toLowerCase()));
  const docImage = images.find(
    (image) => image.id === npc.portraitImageId || `media/${image.name}` === npc.portraitImageId || image.name === npc.portraitImageId,
  );
  const src = firstPortrait([
    savedImage ? `data:${savedImage.mime};base64,${savedImage.bytesBase64}` : "",
    docImage?.bytesBase64 ? `data:${docImage.mime};base64,${docImage.bytesBase64}` : "",
  ]);
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt="" src={src} />;
  }
  const initials = npc.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <div className="dm-live-portrait-fallback" aria-hidden="true">
      {initials || "NPC"}
    </div>
  );
}
