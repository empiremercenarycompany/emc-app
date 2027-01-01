import { isPlaceholder, normalizeLabel, splitList, stripLabel } from "@/lib/dm-dashboard/labels";
import { isNpcSectionHeading, npcHeading, readNpcLabel } from "@/lib/dm-dashboard/npc-panel";
import { isSafeHref, readDocx, resolveInternalId } from "@/lib/dm-dashboard/ooxml";
import { parseClockMinutes, parseElapsedRange } from "@/lib/dm-dashboard/clock";
import type {
  BlockKind,
  ParseResult,
  PrepCheck,
  PrepHeader,
  PrepLoot,
  PrepNpc,
  PrepReveal,
  PrepScene,
  PrepSignoff,
  PrepSnapshot,
  PrepTab,
  PrepWarning,
  RichParagraph,
} from "@/lib/dm-dashboard/types";

const HEADER_LABELS = [
  "Status",
  "Format",
  "Session date",
  "Start time",
  "End time",
  "Time zone",
  "Duration",
  "Rules",
  "Squads",
  "Characters",
  "Sessions",
  "Session",
];

const SCENE_LABELS = [
  "Scene ID",
  "Planned minutes",
  "Priority",
  "Trim",
  "Where",
  "Who",
  "Encounter",
  "From",
  "Next",
  "Nova Board",
  "Music",
  "One-shots",
  "NPCs",
  "Stat blocks",
  "Maps",
  "Handouts",
  "Image",
  "Environment (sight, sound, smell)",
  "People in the room",
];

function tabKind(title: string): PrepTab["kind"] {
  const key = normalizeLabel(title).replace(/^\d+\s*[·.:\-]\s*/, "");
  if (key.startsWith("episode flow")) return "flow";
  if (key.startsWith("stat blocks")) return "npcs";
  if (key.includes("one-page") || key.includes("co-dm")) return "sheet";
  if (key.startsWith("what actually happened")) return "history";
  if (key.startsWith("emc") || key.includes("dm knowledge") || key.includes("session prep")) return "knowledge";
  return "unknown";
}

function classify(paragraph: RichParagraph): RichParagraph {
  const text = paragraph.text.trim();
  const label = normalizeLabel(text);
  let kind: BlockKind = "body";
  if (paragraph.heading) kind = "heading";
  else if (paragraph.fill === "F1F3F4" || SCENE_LABELS.some((item) => stripLabel(text, [item]))) kind = "scene-header";
  else if (paragraph.fill === "EEF2F8") kind = "overview";
  else if (paragraph.fill === "F4F0FA" || label.startsWith("environment") || label.startsWith("people in the room")) kind = "environment";
  else if (paragraph.fill === "EAF1FB") kind = "read-aloud";
  else if (paragraph.fill === "FFF8E1" || label.startsWith("contingency")) kind = "contingency";
  else if (paragraph.fill === "FCE8E6" || label.includes("dm-only")) kind = "secret";
  else if (label.includes("landing checkpoint") || (paragraph.fill === "FEF0DB" && label.includes("landing checkpoint"))) kind = "checkpoint";
  else if (paragraph.fill === "FEF0DB" || label.startsWith("flag ") || label.startsWith("sign-off")) kind = "flag";
  else if (paragraph.fill === "1F3864" || label.includes("must-hit beats")) kind = "beats";
  else if (label.startsWith("next scene") || label.startsWith("end") || paragraph.runs.some((run) => run.color === "137333" && /next scene|end/i.test(paragraph.text)))
    kind = "next";
  else if (paragraph.runs.some((run) => run.highlight === "yellow") || label.startsWith("pc choice")) kind = "choice";
  else if (paragraph.runs.some((run) => run.highlight === "green") || label.startsWith("table prompt")) kind = "prompt";
  else if (/\bproposed\b/i.test(text) && !/not canon|marked proposed/i.test(text)) kind = "proposed";
  const labeled = stripLabel(text, [...HEADER_LABELS, ...SCENE_LABELS, "Look", "Look, from sources", "Manner", "Voice anchor (permanent)", "Voice anchor", "Backstory for the DM", "Backstory", "Lines", "Role", "Tonight", "Check", "Skill", "DC", "Success", "Fail", "Player-safe reveal", "Reveal", "Recipients", "Kind", "Loot", "Holder", "Sign-off", "Suggestion", "Why", "Rebuttal", "Mitigation", "Portrait", "Map"]);
  return { ...paragraph, kind, label: labeled?.label ?? null };
}

function applyLinks(paragraphs: RichParagraph[], bookmarks: Record<string, string>, warnings: PrepWarning[]): void {
  for (const paragraph of paragraphs) {
    for (const run of paragraph.runs) {
      const internal = resolveInternalId(run.href, run.anchor, bookmarks);
      if (internal) {
        run.internalId = internal;
        run.unresolved = false;
        continue;
      }
      if (run.anchor || (run.href && /docs\.google\.com\/document\/d\/FICTIONAL_FIXTURE|#heading=h\./i.test(run.href) && !internal)) {
        run.unresolved = true;
        warnings.push({ code: "unresolved-link", message: `Unresolved link: ${run.text || run.href || run.anchor}` });
      } else if (run.href && !isSafeHref(run.href)) {
        run.href = null;
        run.unresolved = true;
        warnings.push({ code: "unsafe-link", message: `Blocked a link that is not http(s): ${run.text}` });
      }
    }
  }
}

function paragraphLines(paragraph: RichParagraph): string[] {
  return paragraph.text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
}

const INLINE_LABELS = [
  "Scene ID",
  "Planned minutes",
  "Priority",
  "Trim",
  "Where",
  "Who",
  "Encounter",
  "From",
  "Next",
  "Nova Board",
  "Music",
  "One-shots",
  "NPCs",
  "Stat blocks",
  "Maps",
  "Handouts",
];

function splitInlineLabels(line: string): string[] {
  const pattern = new RegExp(
    `(?:^|[\\s.])((?:🎵\\s*)?(?:${INLINE_LABELS.map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\s*:)`,
    "gi",
  );
  const hits = [...line.matchAll(pattern)];
  if (hits.length < 2 && !(hits.length === 1 && hits[0].index === 0)) {
    if (hits.length === 1 && (hits[0].index ?? 0) > 0) {
      const start = (hits[0].index ?? 0) + (hits[0][0].startsWith(" ") || hits[0][0].startsWith(".") ? 1 : 0);
      return [line.slice(0, start).trim(), line.slice(start).trim()].filter(Boolean);
    }
    return [line];
  }
  const parts: string[] = [];
  for (let index = 0; index < hits.length; index += 1) {
    const hit = hits[index];
    const rawStart = hit.index ?? 0;
    const start = rawStart + (hit[0].length - hit[1].length);
    if (index === 0 && start > 0) parts.push(line.slice(0, start).trim());
    const end = index + 1 < hits.length ? (hits[index + 1].index ?? line.length) + ((hits[index + 1][0].length - hits[index + 1][1].length)) : line.length;
    parts.push(line.slice(start, end).trim());
  }
  return parts.filter(Boolean);
}

export function sceneLines(paragraph: RichParagraph): string[] {
  return paragraphLines(paragraph).flatMap((line) => splitInlineLabels(line));
}

export function isSceneHeaderParagraph(paragraph: RichParagraph): boolean {
  const lines = sceneLines(paragraph);
  return lines.length > 0 && lines.every((line) => Boolean(stripLabel(line, SCENE_LABELS)));
}

function fieldMap(paragraphs: RichParagraph[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const paragraph of paragraphs) {
    for (const line of paragraphLines(paragraph)) {
      const found = stripLabel(line, [...HEADER_LABELS, ...SCENE_LABELS, "Never cut", "Landing Checkpoint", "Start", "Goal", "Must land", "Remember", "Minis", "Before play"]);
      if (found && !map.has(found.label.toLowerCase())) map.set(found.label.toLowerCase(), found.rest);
    }
  }
  return map;
}

function parseHeader(tab: PrepTab): PrepHeader {
  const fields = fieldMap(tab.paragraphs);
  const lines = tab.paragraphs.flatMap((paragraph) => paragraphLines(paragraph));
  const sessionLine = lines.find((text) => /^session:/i.test(text.trim())) ?? "";
  const squadLine = lines.find((text) => /squads:/i.test(text)) ?? "";
  const dateFromTitle = tab.title.match(/([A-Z][a-z]{2}\s+[A-Z][a-z]{2}\s+\d{1,2},\s+\d{4})/);
  const timeFromSession = sessionLine.match(/(\d{1,2}:\d{2}\s*[AP]M)\s*[–-]\s*(\d{1,2}:\d{2}\s*[AP]M)/i);
  const squadsFromLine = (fields.get("squads") ?? squadLine.split(/squads:/i)[1] ?? "")
    .split(/[:.]/)[0]
    ?.split(/,| and /i)
    .map((part) => part.trim())
    .filter(Boolean) ?? [];
  const charactersFromLine = (fields.get("characters") ?? squadLine.split(":").slice(2).join(":") ?? "")
    .replace(/\.$/, "")
    .split(/,| and /i)
    .map((part) => part.trim())
    .filter(Boolean);
  const durationRaw = fields.get("duration") ?? sessionLine.match(/\((\d+)\s*hours?\)/i)?.[0] ?? "";
  const durationMinutes = durationRaw.match(/(\d+)\s*min/i)
    ? Number(durationRaw.match(/(\d+)\s*min/i)?.[1])
    : durationRaw.match(/(\d+)\s*hour/i)
      ? Number(durationRaw.match(/(\d+)\s*hour/i)?.[1]) * 60
      : null;
  const status = fields.get("status") ?? null;
  return {
    title: tab.title,
    status,
    format: fields.get("format") ?? null,
    sessionDate: fields.get("session date") ?? (dateFromTitle ? isoFromLongDate(dateFromTitle[1]) : null),
    startTime: fields.get("start time") ?? timeFromSession?.[1] ?? null,
    endTime: fields.get("end time") ?? timeFromSession?.[2] ?? null,
    timeZone: fields.get("time zone") ?? sessionLine.match(/\b(MT|MDT|MST|America\/Denver)\b/)?.[1] ?? null,
    durationMinutes,
    rules: fields.get("rules") ?? (sessionLine.match(/2024 rules/i) ? "2024 rules" : null),
    squads: fields.get("squads") ? splitList(fields.get("squads")) : squadsFromLine,
    characters: fields.get("characters") ? splitList(fields.get("characters")) : charactersFromLine,
    locked: /^locked$/i.test(status ?? ""),
    sessionsAll: /^all$/i.test(fields.get("sessions") ?? ""),
  };
}

function isoFromLongDate(value: string): string | null {
  const parsed = new Date(`${value} UTC`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

function parseScenes(paragraphs: RichParagraph[], warnings: PrepWarning[]): PrepScene[] {
  const scenes: PrepScene[] = [];
  let act: string | null = null;
  let current: PrepScene | null = null;
  const push = () => {
    if (current) scenes.push(current);
    current = null;
  };
  for (const paragraph of paragraphs) {
    const text = paragraph.text.trim();
    if (paragraph.heading === 2 && /^act\b/i.test(text)) {
      act = text;
      continue;
    }
    if (paragraph.heading === 3 && /landing checkpoint/i.test(text)) {
      push();
      current = scenes.pop() ?? null;
      if (current) {
        current.paragraphs.push(paragraph);
        current.imageIds.push(...paragraph.imageIds);
      }
      continue;
    }
    if (paragraph.heading === 3 && /^scene\s+\d+/i.test(text)) {
      push();
      const elapsed = parseElapsedRange(text);
      const clock = text.match(/·\s*(about\s+)?(\d{1,2}:\d{2}\s*[AP]M)/i);
      current = {
        id: paragraph.bookmark ?? paragraph.id,
        stableId: null,
        title: text,
        act,
        plannedMinutes: null,
        elapsedStart: elapsed.start,
        elapsedEnd: elapsed.end,
        clockLabel: clock?.[2] ?? null,
        priority: null,
        trim: null,
        where: null,
        who: null,
        encounter: null,
        from: null,
        next: null,
        nova: null,
        music: null,
        oneShots: null,
        environment: null,
        people: null,
        npcs: [],
        statBlocks: [],
        maps: [],
        handouts: [],
        imageIds: [...paragraph.imageIds],
        checks: [],
        reveals: [],
        paragraphs: [paragraph],
        timingIssue: elapsed.issue,
      };
      if (elapsed.issue) warnings.push({ code: "timing", message: `${text}: ${elapsed.issue}`, sceneId: current.id });
      continue;
    }
    if (!current) continue;
    current.paragraphs.push(paragraph);
    current.imageIds.push(...paragraph.imageIds);
    for (const line of sceneLines(paragraph)) {
      const labeled = stripLabel(line, SCENE_LABELS);
      if (!labeled) continue;
      const key = labeled.label.toLowerCase();
      if (key === "scene id") current.stableId = labeled.rest;
      else if (key === "planned minutes") current.plannedMinutes = Number(labeled.rest) || null;
      else if (key === "priority") current.priority = labeled.rest;
      else if (key === "trim") current.trim = labeled.rest;
      else if (key === "where") current.where = labeled.rest;
      else if (key === "who") current.who = labeled.rest;
      else if (key === "encounter") current.encounter = labeled.rest;
      else if (key === "from") current.from = labeled.rest;
      else if (key === "next") current.next = labeled.rest;
      else if (key === "nova board") current.nova = labeled.rest;
      else if (key === "music") current.music = labeled.rest;
      else if (key === "one-shots") current.oneShots = labeled.rest;
      else if (key === "npcs") current.npcs = splitList(labeled.rest);
      else if (key === "stat blocks") current.statBlocks = splitList(labeled.rest);
      else if (key === "maps") current.maps = splitList(labeled.rest);
      else if (key === "handouts") current.handouts = splitList(labeled.rest);
      else if (key.startsWith("environment")) current.environment = labeled.rest;
      else if (key.startsWith("people in the room")) current.people = labeled.rest;
    }
    const check = readCheck(current, paragraph);
    if (check) current.checks.push(check);
    const reveal = readReveal(paragraph);
    if (reveal) current.reveals.push(reveal);
  }
  push();
  for (const scene of scenes) {
    if (!scene.environment) warnings.push({ code: "missing-environment", message: `${scene.title} has no Environment paragraph.`, sceneId: scene.id });
    if (!scene.people) warnings.push({ code: "missing-people", message: `${scene.title} has no People in the room paragraph.`, sceneId: scene.id });
    if (scene.plannedMinutes == null && scene.elapsedStart == null) {
      warnings.push({ code: "timing", message: `${scene.title} has no planned minutes or elapsed range.`, sceneId: scene.id });
    }
  }
  return scenes;
}

function readCheck(scene: PrepScene, paragraph: RichParagraph): PrepCheck | null {
  const text = paragraph.text.trim();
  const combined = text.match(/^(?:check:\s*)?([A-Za-z][A-Za-z ]+?)\s+DC\s+(\d+)/i);
  if (combined && !/^success|^fail|^skill|^dc:/i.test(text)) {
    return { skill: combined[1].replace(/^check:\s*/i, "").trim(), dc: combined[2], success: null, fail: null, source: text };
  }
  const skill = stripLabel(text, ["Skill"]);
  const dc = stripLabel(text, ["DC"]);
  const success = stripLabel(text, ["Success"]);
  const fail = stripLabel(text, ["Fail"]);
  const last = scene.checks[scene.checks.length - 1];
  if (skill && last) last.skill = skill.rest;
  else if (dc && last) last.dc = dc.rest;
  else if (success && last) last.success = success.rest;
  else if (fail && last) last.fail = fail.rest;
  else if (skill) return { skill: skill.rest, dc: null, success: null, fail: null, source: text };
  return null;
}

function readReveal(paragraph: RichParagraph): PrepReveal | null {
  const found = stripLabel(paragraph.text, ["Player-safe reveal", "Reveal"]);
  if (!found) return null;
  return { text: found.rest, recipients: "attending", kind: "unknown" };
}

function attachRevealMeta(scenes: PrepScene[]): void {
  for (const scene of scenes) {
    let current: PrepReveal | null = null;
    for (const paragraph of scene.paragraphs) {
      const reveal = readReveal(paragraph);
      if (reveal) {
        current = scene.reveals.find((item) => item.text === reveal.text) ?? reveal;
        continue;
      }
      if (!current) continue;
      const recipients = stripLabel(paragraph.text, ["Recipients"]);
      const kind = stripLabel(paragraph.text, ["Kind"]);
      if (recipients) current.recipients = recipients.rest;
      if (kind && /^(truth|rumor|false)$/i.test(kind.rest)) current.kind = kind.rest.toLowerCase() as PrepReveal["kind"];
    }
  }
}

function blankNpc(paragraph: RichParagraph, text: string): PrepNpc {
  const heading = npcHeading(text);
  return {
    id: paragraph.bookmark ?? paragraph.id,
    name: heading.names[0] ?? text,
    names: heading.names,
    role: heading.role,
    status: heading.status,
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
    portraitImageId: paragraph.imageIds[0] ?? null,
    statBlocks: [],
    paragraphs: [paragraph],
  };
}

function applyNpcLine(npc: PrepNpc, text: string, pending: { key: ReturnType<typeof readNpcLabel> extends infer T ? (T extends { key: infer K } ? K : never) : never } | null): typeof pending {
  const labeled = readNpcLabel(text);
  if (labeled) {
    if (labeled.rest && !isPlaceholder(labeled.rest)) npc[labeled.key] = labeled.rest;
    return labeled.rest ? null : { key: labeled.key };
  }
  if (pending && text && !isPlaceholder(text)) {
    npc[pending.key] = npc[pending.key] ? `${npc[pending.key]}\n${text}` : text;
  }
  return pending;
}

export function parseNpcs(paragraphs: RichParagraph[], warnings: PrepWarning[]): PrepNpc[] {
  const npcs: PrepNpc[] = [];
  let current: PrepNpc | null = null;
  let stat: { id: string; title: string; paragraphs: RichParagraph[] } | null = null;
  let section = false;
  let pending: { key: NonNullable<ReturnType<typeof readNpcLabel>>["key"] } | null = null;
  for (const paragraph of paragraphs) {
    const text = paragraph.text.trim();
    if (paragraph.heading === 2 && text && isNpcSectionHeading(text)) {
      if (current) npcs.push(current);
      current = null;
      section = true;
      stat = null;
      pending = null;
      continue;
    }
    if ((paragraph.heading === 2 && text) || (section && paragraph.heading === 3 && text)) {
      if (current) npcs.push(current);
      if (paragraph.heading === 2) section = false;
      current = blankNpc(paragraph, text);
      stat = null;
      pending = null;
      continue;
    }
    if (!current) continue;
    current.paragraphs.push(paragraph);
    if (paragraph.imageIds[0] && !current.portraitImageId) current.portraitImageId = paragraph.imageIds[0];
    if (!section && paragraph.heading === 3) {
      stat = { id: paragraph.bookmark ?? paragraph.id, title: text, paragraphs: [paragraph] };
      current.statBlocks.push(stat);
      pending = null;
      continue;
    }
    if (stat) stat.paragraphs.push(paragraph);
    pending = applyNpcLine(current, text, pending);
    if (paragraph.kind === "secret" || /\[dm-only\]/i.test(text)) current.secrets.push(text);
  }
  if (current) npcs.push(current);
  for (const npc of npcs) {
    const blockText = npc.paragraphs.map((paragraph) => paragraph.text).join("\n");
    const selfStat = /\bAC\s*\d+/i.test(blockText) && /\bHP\s*\d+/i.test(blockText);
    if (selfStat && npc.statBlocks.length === 0) {
      npc.statBlocks.push({ id: npc.id, title: npc.name, paragraphs: npc.paragraphs });
      npc.role = npc.role ?? "stat block";
    }
    if (selfStat && !npc.look && !npc.voice && !npc.manner) continue;
    if (!npc.voice) warnings.push({ code: "missing-voice", message: `${npc.name} has no voice anchor.` });
    if (!npc.portraitImageId) warnings.push({ code: "missing-portrait", message: `${npc.name} has no portrait.` });
    if (!npc.look) warnings.push({ code: "missing-look", message: `${npc.name} has no look.` });
  }
  return npcs;
}

function collectSignoffs(paragraphs: RichParagraph[]): PrepSignoff[] {
  const items: PrepSignoff[] = [];
  let current: PrepSignoff | null = null;
  for (const paragraph of paragraphs) {
    const sign = stripLabel(paragraph.text, ["Sign-off"]);
    if (sign) {
      current = { title: sign.rest, suggestion: null, why: null, rebuttal: null, mitigation: null };
      items.push(current);
      continue;
    }
    if (!current) continue;
    const suggestion = stripLabel(paragraph.text, ["Suggestion"]);
    const why = stripLabel(paragraph.text, ["Why"]);
    const rebuttal = stripLabel(paragraph.text, ["Rebuttal"]);
    const mitigation = stripLabel(paragraph.text, ["Mitigation"]);
    if (suggestion) current.suggestion = suggestion.rest;
    if (why) current.why = why.rest;
    if (rebuttal) current.rebuttal = rebuttal.rest;
    if (mitigation) current.mitigation = mitigation.rest;
  }
  return items;
}

function collectLoot(paragraphs: RichParagraph[]): PrepLoot[] {
  const items: PrepLoot[] = [];
  let current: PrepLoot | null = null;
  for (const paragraph of paragraphs) {
    const loot = stripLabel(paragraph.text, ["Loot"]);
    if (loot) {
      current = { item: loot.rest, holder: null };
      items.push(current);
      continue;
    }
    const holder = stripLabel(paragraph.text, ["Holder"]);
    if (holder && current) current.holder = holder.rest;
    const legacy = paragraph.text.match(/^([^:]+):\s*give to\s+(.+)\.?$/i);
    if (legacy) items.push({ item: legacy[1].trim(), holder: legacy[2].replace(/\.$/, "").trim() });
  }
  return items;
}

export function parsePrepDocx(bytes: Uint8Array): ParseResult {
  let raw;
  try {
    raw = readDocx(bytes);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "That Word file could not be read." };
  }
  const warnings: PrepWarning[] = [];
  const paragraphs = raw.paragraphs.map(classify);
  applyLinks(paragraphs, raw.bookmarks, warnings);
  const tabs: PrepTab[] = [];
  let current: PrepTab | null = null;
  for (const paragraph of paragraphs) {
    if (paragraph.heading === 1) {
      const onlyLabel = current && current.paragraphs.length === 1 && current.paragraphs[0]?.heading === 1;
      if (onlyLabel && current) {
        current.paragraphs.push(paragraph);
        if (current.kind === "unknown") current.kind = tabKind(paragraph.text);
        continue;
      }
      current = {
        id: paragraph.bookmark ?? paragraph.id,
        title: paragraph.text.trim(),
        kind: tabKind(paragraph.text),
        paragraphs: [paragraph],
      };
      tabs.push(current);
      continue;
    }
    if (!current) {
      current = { id: "unknown", title: "Unknown", kind: "unknown", paragraphs: [] };
      tabs.push(current);
    }
    current.paragraphs.push(paragraph);
  }
  if (tabs[0] && tabs[0].kind === "unknown") tabs[0].kind = "knowledge";
  const knowledge = tabs.find((tab) => tab.kind === "knowledge") ?? tabs[0];
  const flow = tabs.find((tab) => tab.kind === "flow");
  const npcTab = tabs.find((tab) => tab.kind === "npcs");
  if (!knowledge) return { ok: false, error: "The prep document has no readable tabs." };
  if (!flow) {
    return { ok: false, error: "Episode Flow is missing. The dashboard needs that tab to run a session.", snapshot: undefined };
  }
  for (const needed of ["knowledge", "flow", "npcs", "sheet", "history"] as const) {
    if (!tabs.some((tab) => tab.kind === needed)) {
      warnings.push({ code: "missing-tab", message: `Missing tab: ${needed}.` });
    }
  }
  const header = parseHeader(tabs[0] ?? knowledge);
  const scenes = parseScenes(flow.paragraphs, warnings);
  attachRevealMeta(scenes);
  const npcs = npcTab ? parseNpcs(npcTab.paragraphs, warnings) : [];
  const beats = knowledge.paragraphs
    .filter((paragraph) => paragraph.kind === "beats" && !/must-hit beats/i.test(paragraph.text))
    .map((paragraph) => paragraph.text.replace(/^\d+\.\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 3);
  const glance = fieldMap(knowledge.paragraphs);
  const flags = knowledge.paragraphs
    .filter((paragraph) => /^flag\s+\d+/i.test(normalizeLabel(paragraph.text)))
    .map((paragraph) => ({ text: paragraph.text, resolved: /\bresolved\b/i.test(paragraph.text) }));
  const conflicts = paragraphs.filter((paragraph) => /conflicting sources/i.test(paragraph.text)).map((paragraph) => paragraph.text);
  const proposed = paragraphs
    .filter((paragraph) => paragraph.kind === "proposed")
    .map((paragraph) => paragraph.text);
  if (!header.sessionDate || !header.startTime) {
    warnings.push({ code: "missing-header", message: "Session date or start time is missing." });
  }
  if (header.format && header.format !== "EMC-PREP-1") {
    warnings.push({ code: "format", message: `Unknown format ${header.format}. Older labels are still read.` });
  }
  for (const note of [...raw.comments, ...raw.trackedChanges]) warnings.push({ code: "comments", message: note });
  const snapshot: PrepSnapshot = {
    header,
    tabs,
    scenes,
    npcs,
    beats,
    neverCut: glance.get("never cut") ? [glance.get("never cut") as string] : [],
    trimCues: [
      ...scenes.map((scene) => scene.trim).filter((item): item is string => Boolean(item)),
      ...flow.paragraphs.filter((paragraph) => /^trim cues:/i.test(paragraph.text.trim())).map((paragraph) => paragraph.text),
    ],
    landingCheckpoint: glance.get("landing checkpoint") ?? flow.paragraphs.find((paragraph) => /landing checkpoint/i.test(paragraph.text))?.text ?? null,
    flags,
    conflicts,
    proposed,
    loot: collectLoot(paragraphs),
    signoffs: collectSignoffs(paragraphs),
    images: raw.images.map((image) => ({
      id: `media/${image.name}`,
      name: image.name,
      mime: image.mime,
      bytesBase64: Buffer.from(image.bytes).toString("base64"),
    })),
    warnings,
    sourceDocIds: raw.sourceDocIds,
    bookmarks: raw.bookmarks,
  };
  if (scenes.length === 0) return { ok: false, error: "Episode Flow has no scenes.", snapshot };
  return { ok: true, snapshot };
}

export function snapshotWithoutImages(snapshot: PrepSnapshot): PrepSnapshot {
  return {
    ...snapshot,
    images: snapshot.images.map((image) => ({ ...image, bytesBase64: "" })),
  };
}

export function plannedStartMinutes(header: PrepHeader): number | null {
  return parseClockMinutes(header.startTime);
}
