/** Player-safe lore shapes. Content is supplied from outside this repo. */

export type LoreVisibility = "player" | "dm";

export type LoreSection = {
  id: string;
  title: string;
  summary: string;
  visibility: LoreVisibility;
  order: number;
};

export type LoreArticle = {
  id: string;
  sectionId: string;
  title: string;
  summary: string;
  body: string;
  visibility: LoreVisibility;
  order: number;
};

export type LoreBundle = {
  sections: LoreSection[];
  articles: LoreArticle[];
};

/** Already filtered. These types cannot carry a dm visibility. */
export type PlayerSection = {
  id: string;
  title: string;
  summary: string;
  order: number;
};

export type PlayerArticle = {
  id: string;
  sectionId: string;
  title: string;
  summary: string;
  body: string;
  order: number;
};

export type PlayerLore = {
  sections: PlayerSection[];
  articles: PlayerArticle[];
};

const ID = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || text.length > max) return null;
  return text;
}

function cleanBody(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\r\n/g, "\n").trim();
  if (text.length > 8000) return null;
  return text;
}

function cleanId(value: unknown): string | null {
  if (typeof value !== "string" || !ID.test(value)) return null;
  return value;
}

function cleanOrder(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : 0;
}

function cleanVisibility(value: unknown): LoreVisibility | null {
  if (value === "player" || value === "dm") return value;
  return null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

/**
 * Keep only player-visible sections and articles.
 * A dm section hides every article under it, even one marked player.
 * Any other visibility is dropped.
 */
export function playerLore(bundle: LoreBundle): PlayerLore {
  const sections = bundle.sections
    .filter((section) => section.visibility === "player")
    .slice()
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  const sectionIds = new Set(sections.map((section) => section.id));
  const seen = new Set<string>();
  const articles = bundle.articles
    .filter((article) => article.visibility === "player" && sectionIds.has(article.sectionId))
    .filter((article) => {
      if (seen.has(article.id)) return false;
      seen.add(article.id);
      return true;
    })
    .slice()
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  return {
    sections: sections.map((section) => ({
      id: section.id,
      title: section.title,
      summary: section.summary,
      order: section.order,
    })),
    articles: articles.map((article) => ({
      id: article.id,
      sectionId: article.sectionId,
      title: article.title,
      summary: article.summary,
      body: article.body,
      order: article.order,
    })),
  };
}

/** Parse a document. Unknown visibility is omitted. A bad document is null. */
export function parseLoreBundle(value: unknown): LoreBundle | null {
  const record = asRecord(value);
  if (!record || !Array.isArray(record.sections) || !Array.isArray(record.articles)) return null;
  const sections: LoreSection[] = [];
  const seenSections = new Set<string>();
  for (const item of record.sections) {
    const row = asRecord(item);
    if (!row) continue;
    const id = cleanId(row.id);
    const title = cleanText(row.title, 120);
    const summary = cleanText(row.summary, 280);
    const visibility = cleanVisibility(row.visibility);
    if (!id || !title || summary == null || !visibility || seenSections.has(id)) continue;
    seenSections.add(id);
    sections.push({ id, title, summary, visibility, order: cleanOrder(row.order) });
  }
  const articles: LoreArticle[] = [];
  for (const item of record.articles) {
    const row = asRecord(item);
    if (!row) continue;
    const id = cleanId(row.id);
    const sectionId = cleanId(row.sectionId);
    const title = cleanText(row.title, 120);
    const summary = cleanText(row.summary, 280);
    const body = cleanBody(row.body);
    const visibility = cleanVisibility(row.visibility);
    if (!id || !sectionId || !title || summary == null || body == null || !visibility) continue;
    articles.push({
      id,
      sectionId,
      title,
      summary,
      body,
      visibility,
      order: cleanOrder(row.order),
    });
  }
  return { sections, articles };
}

export type LoreUrl =
  | { kind: "unset" }
  | { kind: "invalid" }
  | { kind: "ok"; url: string };

/** Only an https URL is a source. Anything else is not used. */
export function loreSourceUrl(env: NodeJS.ProcessEnv = process.env): LoreUrl {
  const raw = env.WANDERLUST_LORE_URL?.trim() ?? "";
  if (!raw) return { kind: "unset" };
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || !url.hostname) return { kind: "invalid" };
    return { kind: "ok", url: url.toString() };
  } catch {
    return { kind: "invalid" };
  }
}
