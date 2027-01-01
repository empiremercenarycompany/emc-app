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

export function npcHeading(text: string): { names: string[]; role: string | null; status: string[] } {
  const trimmed = text.trim();
  const groups: string[] = [];
  let rest = trimmed;
  while (true) {
    const match = rest.match(/^(.*\S)\s+\(([^()]*)\)\s*$/);
    if (!match) break;
    groups.unshift(match[2].trim());
    rest = match[1].trim();
  }
  if (groups.length === 0 || !rest) return { names: [trimmed], role: null, status: [] };
  const [inner, ...status] = groups;
  if (/^&/.test(inner) || /\bpartner\b/i.test(inner)) {
    const partner = inner.replace(/^&\s*/, "").trim();
    const short = partner.replace(/^partner\s+/i, "").trim();
    return { names: [rest, partner, short].filter((name, index, all) => name && all.indexOf(name) === index), role: partner, status };
  }
  return { names: [rest], role: inner || null, status };
}

export function repairNpcHeading(npc: PrepNpc): PrepNpc {
  const heading = npc.paragraphs.find((paragraph) => paragraph.heading === 3)?.text ?? npc.paragraphs[0]?.text;
  if (heading?.trim()) {
    const parsed = npcHeading(heading);
    return { ...npc, name: parsed.names[0] ?? npc.name, names: parsed.names.length ? parsed.names : npc.names, role: parsed.role, status: parsed.status };
  }
  const broken = npc.role?.match(/^(.*?)\)\s+\((.+)$/);
  if (!broken) return { ...npc, status: npc.status ?? [] };
  return {
    ...npc,
    role: broken[1].trim() || null,
    status: broken[2]
      .split(/\)\s+\(/)
      .map((part) => part.replace(/\)$/, "").trim())
      .filter(Boolean),
  };
}

export function isNpcSectionHeading(text: string): boolean {
  return /^(named npcs|stat blocks(?:\s*&\s*npcs)?|npcs)\b/i.test(text.trim());
}

export function npcNames(npc: PrepNpc): string[] {
  const names = npc.names?.length ? npc.names : [npc.name];
  return names.filter(Boolean);
}

function nameTokens(name: string): string[] {
  const tokens = name
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (tokens[0] === "the") tokens.shift();
  return tokens;
}

function sameTokens(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((token, index) => token === right[index]);
}

function tokenPrefix(query: string[], known: string[]): boolean {
  return query.length > 0 && query.length <= known.length && query.every((token, index) => token === known[index]);
}

function tokenSuffix(query: string[], known: string[]): boolean {
  if (query.length === 0 || query.length > known.length) return false;
  const offset = known.length - query.length;
  return query.every((token, index) => token === known[offset + index]);
}

function tokenSubset(query: string[], known: string[]): boolean {
  return query.length > 0 && query.every((token) => known.includes(token));
}

function usableQuery(tokens: string[]): boolean {
  return tokens.join("").length >= 3;
}

function npcMatches(npc: PrepNpc, query: string[], mode: "exact" | "partial"): boolean {
  return npcNames(npc).some((name) => {
    const known = nameTokens(name);
    if (known.length === 0) return false;
    if (mode === "exact") return sameTokens(query, known);
    return tokenPrefix(query, known) || tokenSuffix(query, known) || tokenSubset(query, known);
  });
}

export function findNpc(npcs: PrepNpc[], text: string): PrepNpc | null {
  const query = nameTokens(text);
  if (!usableQuery(query)) return null;
  const exact = npcs.filter((npc) => npcMatches(npc, query, "exact"));
  if (exact.length === 1) return exact[0] ?? null;
  if (exact.length > 1) return null;
  const partial = npcs.filter((npc) => npcMatches(npc, query, "partial"));
  return partial.length === 1 ? partial[0] ?? null : null;
}

export function linkableNpcNames(npcs: PrepNpc[]): string[] {
  const names = new Set<string>();
  for (const npc of npcs) {
    for (const name of npcNames(npc)) {
      names.add(name);
      const tokens = name.trim().split(/\s+/).filter(Boolean);
      const start = tokens[0]?.toLowerCase() === "the" ? 1 : 0;
      for (let index = start; index < tokens.length; index += 1) {
        const suffix = tokens.slice(index).join(" ");
        if (findNpc(npcs, suffix)?.id === npc.id) names.add(suffix);
      }
      for (let index = tokens.length - 1; index > start; index -= 1) {
        const prefix = tokens.slice(start, index).join(" ");
        if (findNpc(npcs, prefix)?.id === npc.id) names.add(prefix);
      }
    }
  }
  return [...names];
}

function looksLikeNamedFoe(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed.length < 3 || trimmed.split(/\s+/).length > 5) return false;
  if (!/[A-Z]/.test(trimmed)) return false;
  return !/^(the\s+)?(party|squad|players|characters|company)$/i.test(trimmed);
}

function stubNpc(name: string): PrepNpc {
  return {
    id: `who-${slugifyName(name)}`,
    name,
    names: [name],
    role: null,
    status: [],
    look: null,
    manner: null,
    voice: null,
    backstory: null,
    memoryCard: null,
    obsession: null,
    flaw: null,
    line: null,
    canonTies: null,
    storyRole: null,
    lines: null,
    tonight: null,
    secrets: [],
    portraitImageId: null,
    statBlocks: [],
    paragraphs: [],
  };
}

export function withWhoCreatures(snapshot: PrepSnapshot): PrepSnapshot {
  const npcs = [...snapshot.npcs];
  for (const scene of snapshot.scenes) {
    for (const name of splitPeople(scene.who)) {
      if (!looksLikeNamedFoe(name) || findNpc(npcs, name)) continue;
      npcs.push(stubNpc(name));
    }
  }
  return { ...snapshot, npcs };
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

export function scenesForNpc(npc: PrepNpc, scenes: PrepScene[], npcs: PrepNpc[] = [npc]): { id: string; title: string }[] {
  return scenes
    .filter((scene) => {
      const listed = [...splitPeople(scene.who), ...splitPeople(scene.people), ...scene.npcs];
      if (listed.some((name) => findNpc(npcs, name)?.id === npc.id)) return true;
      const hay = [scene.encounter, ...scene.paragraphs.map((paragraph) => paragraph.text)].filter(Boolean).join("\n");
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
  const npcs = (tab ? read(tab.paragraphs) : snapshot.npcs).map(repairNpcHeading);
  return withWhoCreatures({ ...snapshot, npcs });
}
