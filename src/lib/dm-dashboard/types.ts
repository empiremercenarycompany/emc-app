export type RichRun = {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  font: string | null;
  color: string | null;
  highlight: string | null;
  href: string | null;
  anchor: string | null;
  internalId: string | null;
  unresolved: boolean;
};

export type RichParagraph = {
  id: string;
  text: string;
  style: string | null;
  heading: 1 | 2 | 3 | null;
  fill: string | null;
  border: string | null;
  indentPt: number | null;
  listLevel: number | null;
  kind: BlockKind;
  label: string | null;
  runs: RichRun[];
  imageIds: string[];
  bookmark: string | null;
};

export type BlockKind =
  | "heading"
  | "scene-header"
  | "overview"
  | "environment"
  | "read-aloud"
  | "contingency"
  | "secret"
  | "flag"
  | "checkpoint"
  | "beats"
  | "next"
  | "choice"
  | "prompt"
  | "proposed"
  | "body";

export type PrepWarning = {
  code: string;
  message: string;
  sceneId?: string;
};

export type PrepCheck = {
  skill: string | null;
  dc: string | null;
  success: string | null;
  fail: string | null;
  source: string;
};

export type PrepReveal = {
  text: string;
  recipients: string;
  kind: "truth" | "rumor" | "false" | "unknown";
};

export type PrepLoot = {
  item: string;
  holder: string | null;
};

export type PrepSignoff = {
  title: string;
  suggestion: string | null;
  why: string | null;
  rebuttal: string | null;
  mitigation: string | null;
};

export type PrepImage = {
  id: string;
  name: string;
  mime: string;
  bytesBase64: string;
};

export type PrepNpc = {
  id: string;
  name: string;
  names: string[];
  role: string | null;
  status?: string[] | null;
  look: string | null;
  manner: string | null;
  voice: string | null;
  backstory: string | null;
  memoryCard: string | null;
  obsession: string | null;
  flaw: string | null;
  line: string | null;
  canonTies: string | null;
  storyRole: string | null;
  lines: string | null;
  tonight: string | null;
  secrets: string[];
  portraitImageId: string | null;
  statBlocks: { id: string; title: string; paragraphs: RichParagraph[] }[];
  paragraphs: RichParagraph[];
};

export type PrepScene = {
  id: string;
  stableId: string | null;
  title: string;
  act: string | null;
  plannedMinutes: number | null;
  elapsedStart: number | null;
  elapsedEnd: number | null;
  clockLabel: string | null;
  priority: string | null;
  trim: string | null;
  where: string | null;
  who: string | null;
  encounter: string | null;
  from: string | null;
  next: string | null;
  nova: string | null;
  music: string | null;
  oneShots: string | null;
  environment: string | null;
  people: string | null;
  npcs: string[];
  statBlocks: string[];
  maps: string[];
  handouts: string[];
  imageIds: string[];
  checks: PrepCheck[];
  reveals: PrepReveal[];
  paragraphs: RichParagraph[];
  timingIssue: string | null;
};

export type PrepTab = {
  id: string;
  title: string;
  kind: "knowledge" | "flow" | "npcs" | "sheet" | "history" | "unknown";
  paragraphs: RichParagraph[];
};

export type PrepHeader = {
  title: string;
  status: string | null;
  format: string | null;
  sessionDate: string | null;
  startTime: string | null;
  endTime: string | null;
  timeZone: string | null;
  durationMinutes: number | null;
  rules: string | null;
  squads: string[];
  characters: string[];
  locked: boolean;
  sessionsAll: boolean;
};

export type PrepSnapshot = {
  header: PrepHeader;
  tabs: PrepTab[];
  scenes: PrepScene[];
  npcs: PrepNpc[];
  beats: string[];
  neverCut: string[];
  trimCues: string[];
  landingCheckpoint: string | null;
  flags: { text: string; resolved: boolean }[];
  conflicts: string[];
  proposed: string[];
  loot: PrepLoot[];
  signoffs: PrepSignoff[];
  images: PrepImage[];
  warnings: PrepWarning[];
  sourceDocIds: string[];
  bookmarks: Record<string, string>;
};

export type ParseResult =
  | { ok: true; snapshot: PrepSnapshot }
  | { ok: false; error: string; snapshot?: PrepSnapshot };
