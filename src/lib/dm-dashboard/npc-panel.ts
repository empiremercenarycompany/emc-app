import { splitList } from "@/lib/dm-dashboard/labels";
import type { PrepNpc, PrepScene, PrepSnapshot } from "@/lib/dm-dashboard/types";

/**
 * Panel fields a later vault sync can fill without changing the drawer.
 * Match vault notes on frontmatter slug and name, and keep campaign: emc.
 * NPCs/<Name>.md, Places/<Name>.md, and Factions/<Name>.md use kind npc, place, or faction.
 * Portrait: frontmatter image (vault-relative), else the first ![[Images/...]] embed.
 * A blank image field means no image. Fall through to the next source, then the placeholder.
 * Files are Images/<Name>_portrait.jpg for an NPC or faction, and Images/<Name>_scene.jpg for a place.
 * A faction is a note in Factions/ or a note whose kind is faction. Older faction notes can still
 * sit in Places/ with kind: place, and those stay places until the kind or folder changes.
 * dm_only: true closes the whole note. secrets stays DM-only even when the note is open.
 * glossary_dossiers may be empty. Keep that tier in the chain, and do not depend on it.
 */
export type VaultPanelFields = {
  slug: string | null;
  name: string;
  kind: "npc" | "place" | "faction";
  campaign: string | null;
  dmOnly: boolean;
  image: string | null;
  description: string | null;
  personality: string | null;
  voice: string | null;
  looks: string | null;
  banter: string | null;
  encounters: string | null;
  secrets: string | null;
  look: string | null;
  obsession: string | null;
  flaw: string | null;
  line: string | null;
  canonTies: string | null;
  sampleLines: string | null;
  storyRole: string | null;
};

export type GlossaryPanelRow = {
  name: string;
  slug?: string | null;
  kind?: string | null;
  summary?: string | null;
  dmOnly?: boolean;
  looks?: string | null;
  voice?: string | null;
  personality?: string | null;
  encounters?: string | null;
  secrets?: string | null;
  banter?: string | null;
};

export type PanelLine = { label: string; value: string };

const EMOJI = /^[\p{Extended_Pictographic}\p{Emoji_Presentation}\uFE0F\u200D⏱🎵🎯▶►]+\s*/u;

const NPC_LABELS: { key: keyof Pick<PrepNpc, "look" | "voice" | "memoryCard" | "obsession" | "flaw" | "line" | "canonTies" | "storyRole" | "lines" | "manner" | "backstory" | "tonight">; labels: string[] }[] = [
  { key: "look", labels: ["Look, from sources", "Look"] },
  { key: "voice", labels: ["Permanent Voice Anchor", "Voice anchor (permanent)", "Voice anchor", "Voice"] },
  { key: "memoryCard", labels: ["Character Memory Card"] },
  { key: "obsession", labels: ["Core Obsession"] },
  { key: "flaw", labels: ["Fatal Flaw"] },
  { key: "line", labels: ["Line He Won't Cross", "Line She Won't Cross", "Line They Won't Cross"] },
  { key: "canonTies", labels: ["Canon Ties"] },
  { key: "storyRole", labels: ["Story Role"] },
  { key: "lines", labels: ["Sample Lines", "Lines"] },
  { key: "manner", labels: ["Manner"] },
  { key: "backstory", labels: ["Backstory for the DM", "Backstory"] },
  { key: "tonight", labels: ["Tonight"] },
];

export function vaultNoteKind(path: string, kind: string | null | undefined): "npc" | "place" | "faction" | null {
  const folder = path.split("/")[0] ?? "";
  const normalized = (kind ?? "").trim().toLowerCase();
  if (folder === "Factions" || normalized === "faction") return "faction";
  if (folder === "NPCs" || normalized === "npc") return "npc";
  if (folder === "Places" || normalized === "place") return "place";
  return null;
}

export function vaultImagePath(image: string | null | undefined, body: string): string | null {
  const front = image?.trim() ?? "";
  if (front) return front;
  const embed = body.match(/!\[\[(Images\/[^\]|]+)(?:\|[^\]]*)?\]\]/);
  return embed?.[1]?.trim() || null;
}

export function firstPortrait(sources: Array<string | null | undefined>): string | null {
  for (const source of sources) {
    const value = source?.trim() ?? "";
    if (value) return value;
  }
  return null;
}

export function slugifyName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function readNpcLabel(text: string): { key: (typeof NPC_LABELS)[number]["key"]; rest: string } | null {
  const trimmed = text.replace(EMOJI, "").trim();
  for (const entry of NPC_LABELS) {
    for (const label of entry.labels) {
      const pattern = new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\s*\\([^)]*\\))?\\s*:\\s*(.*)$`, "i");
      const match = trimmed.match(pattern);
      if (match) return { key: entry.key, rest: match[1].trim() };
    }
  }
  return null;
}

export function npcHeading(text: string): { names: string[]; role: string | null } {
  const trimmed = text.trim();
  const named = trimmed.match(/^(.+?)\s+\((.+)\)$/);
  if (!named) return { names: [trimmed], role: null };
  const inner = named[2].trim();
  if (/^&/.test(inner) || /\bpartner\b/i.test(inner)) {
    const partner = inner.replace(/^&\s*/, "").trim();
    const short = partner.replace(/^partner\s+/i, "").trim();
    return { names: [named[1].trim(), partner, short].filter((name, index, all) => name && all.indexOf(name) === index), role: partner };
  }
  return { names: [named[1].trim()], role: inner };
}

export function isNpcSectionHeading(text: string): boolean {
  return /^(named npcs|stat blocks(?:\s*&\s*npcs)?|npcs)\b/i.test(text.trim());
}

export function npcNames(npc: PrepNpc): string[] {
  const names = npc.names?.length ? npc.names : [npc.name];
  return names.filter(Boolean);
}

export function findNpc(npcs: PrepNpc[], text: string): PrepNpc | null {
  const needle = text.trim().toLowerCase();
  if (!needle) return null;
  const hits = npcs.filter((npc) => npcNames(npc).some((name) => name.toLowerCase() === needle || needle.includes(name.toLowerCase())));
  return hits.length === 1 ? hits[0] : hits.sort((a, b) => b.name.length - a.name.length)[0] ?? null;
}

export function splitPeople(value: string | null | undefined): string[] {
  return splitList(value).flatMap((part) => {
    const npc = part.replace(/\.$/, "").trim();
    return npc ? [npc] : [];
  });
}

function mentions(text: string, name: string): boolean {
  if (name.trim().length < 3) return false;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^A-Za-z0-9])${escaped}(?:$|[^A-Za-z0-9])`, "i").test(text);
}

export function scenesForNpc(npc: PrepNpc, scenes: PrepScene[]): { id: string; title: string }[] {
  return scenes
    .filter((scene) => {
      const hay = [scene.who, scene.people, scene.npcs.join(", "), scene.encounter, ...scene.paragraphs.map((paragraph) => paragraph.text)].filter(Boolean).join("\n");
      return npcNames(npc).some((name) => mentions(hay, name));
    })
    .map((scene) => ({ id: scene.id, title: scene.title }));
}

export function matchGlossary(npc: PrepNpc, rows: GlossaryPanelRow[]): GlossaryPanelRow | null {
  const names = npcNames(npc).map((name) => name.toLowerCase());
  const slugs = npcNames(npc).map(slugifyName);
  return (
    rows.find((row) => names.includes(row.name.trim().toLowerCase()) || (row.slug ? slugs.includes(row.slug) : false)) ?? null
  );
}

function pushLine(lines: PanelLine[], label: string, value: string | null | undefined) {
  const text = value?.trim() ?? "";
  if (!text || /^blank$/i.test(text)) return;
  lines.push({ label, value: text });
}

export function prepPanelLines(npc: PrepNpc): PanelLine[] {
  const lines: PanelLine[] = [];
  pushLine(lines, "Role", npc.role);
  pushLine(lines, "Look", npc.look);
  pushLine(lines, "Voice", npc.voice);
  pushLine(lines, "Character Memory Card", npc.memoryCard);
  pushLine(lines, "Core Obsession", npc.obsession);
  pushLine(lines, "Fatal Flaw", npc.flaw);
  pushLine(lines, "Line", npc.line);
  pushLine(lines, "Manner", npc.manner);
  pushLine(lines, "Backstory", npc.backstory);
  pushLine(lines, "Sample Lines", npc.lines);
  pushLine(lines, "Tonight", npc.tonight);
  return lines;
}

export function storyPanelLines(npc: PrepNpc, glossary: GlossaryPanelRow | null): PanelLine[] {
  const lines: PanelLine[] = [];
  pushLine(lines, "Story Role", npc.storyRole);
  pushLine(lines, "Canon Ties", npc.canonTies);
  if (!glossary) return lines;
  pushLine(lines, "Glossary", glossary.summary);
  pushLine(lines, "Glossary look", glossary.looks);
  pushLine(lines, "Glossary voice", glossary.voice);
  pushLine(lines, "Glossary personality", glossary.personality);
  pushLine(lines, "Glossary encounters", glossary.encounters);
  pushLine(lines, "Glossary banter", glossary.banter);
  pushLine(lines, "Glossary secrets", glossary.secrets);
  return lines;
}

export function hydrateSnapshotNpcs(snapshot: PrepSnapshot, read: (paragraphs: PrepSnapshot["tabs"][number]["paragraphs"]) => PrepNpc[]): PrepSnapshot {
  const tab = snapshot.tabs.find((item) => item.kind === "npcs");
  if (!tab) return snapshot;
  return { ...snapshot, npcs: read(tab.paragraphs) };
}
