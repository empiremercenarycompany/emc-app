import { unzipSync } from "fflate";
import { XMLParser } from "fast-xml-parser";
import { hex } from "@/lib/dm-dashboard/labels";
import type { RichParagraph, RichRun } from "@/lib/dm-dashboard/types";

/** Vercel request bodies are capped at 4.5 MB. */
export const MAX_UPLOAD_BYTES = Math.floor(4.5 * 1024 * 1024);
export const MAX_DECOMPRESSED_BYTES = 32 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = 200;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

/** Decode standard and numeric XML entities once. Unknown or invalid entities stay literal. */
export function decodeXmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (whole, body: string) => {
    if (body[0] !== "#") return NAMED_ENTITIES[body] ?? whole;
    const code = body[1] === "x" || body[1] === "X" ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
    if (!Number.isFinite(code) || code < 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return whole;
    return String.fromCodePoint(code);
  });
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  trimValues: false,
  processEntities: false,
  allowBooleanAttributes: true,
  preserveOrder: true,
});

type Xml = Record<string, unknown>;

export type RawImage = { id: string; name: string; mime: string; bytes: Uint8Array };

export type OoxmlDoc = {
  paragraphs: RichParagraph[];
  bookmarks: Record<string, string>;
  images: RawImage[];
  comments: string[];
  trackedChanges: string[];
  sourceDocIds: string[];
};

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function asRecord(value: unknown): Xml | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Xml) : null;
}

function attr(node: unknown, name: string): string | null {
  const rec = asRecord(node);
  if (!rec) return null;
  const attrs = asRecord(rec[":@"]) ?? rec;
  const value = attrs[`@_${name}`] ?? rec[`@_${name}`];
  return typeof value === "string" || typeof value === "number" ? String(value) : null;
}

function tagName(node: unknown): string | null {
  const rec = asRecord(node);
  if (!rec) return null;
  return Object.keys(rec).find((key) => key !== ":@") ?? null;
}

function childrenOf(node: unknown): unknown[] {
  const rec = asRecord(node);
  const name = tagName(node);
  if (!rec || !name) return [];
  return asArray(rec[name] as unknown[]);
}

function findAll(nodes: unknown, name: string, out: unknown[] = []): unknown[] {
  for (const node of asArray(nodes as unknown[])) {
    if (tagName(node) === name) out.push(node);
    findAll(childrenOf(node), name, out);
  }
  return out;
}

function findFirst(nodes: unknown, name: string): unknown | null {
  return findAll(nodes, name)[0] ?? null;
}

function textOf(node: unknown): string {
  if (node == null) return "";
  if (typeof node === "string" || typeof node === "number") return decodeXmlEntities(String(node));
  if (Array.isArray(node)) return node.map(textOf).join("");
  const rec = asRecord(node);
  if (!rec) return "";
  if (typeof rec["#text"] === "string" || typeof rec["#text"] === "number") return decodeXmlEntities(String(rec["#text"]));
  return childrenOf(node).map(textOf).join("");
}

function onOff(node: unknown): boolean | null {
  if (node == null) return null;
  const val = attr(node, "val");
  if (val == null) return true;
  return !["0", "false", "off"].includes(val.toLowerCase());
}

function collectText(nodes: unknown, runs: RichRun[], inherited: Partial<RichRun>, rels: Map<string, string>, images: string[]): void {
  for (const node of asArray(nodes as unknown[])) {
    const name = tagName(node);
    if (!name) continue;
    if (name === "hyperlink") {
      const relId = attr(node, "id");
      const anchor = attr(node, "anchor");
      const href = relId ? (rels.get(relId) ?? null) : null;
      collectText(childrenOf(node), runs, { ...inherited, href, anchor }, rels, images);
      continue;
    }
    if (name === "r") {
      const kids = childrenOf(node);
      const rPr = kids.find((child) => tagName(child) === "rPr");
      const next: Partial<RichRun> = { ...inherited };
      if (rPr) {
        const props = childrenOf(rPr);
        const bold = props.find((child) => tagName(child) === "b");
        const italic = props.find((child) => tagName(child) === "i");
        const underline = props.find((child) => tagName(child) === "u");
        if (bold) next.bold = onOff(bold) !== false;
        if (italic) next.italic = onOff(italic) !== false;
        if (underline) next.underline = onOff(underline) !== false;
        const color = hex(attr(props.find((child) => tagName(child) === "color"), "val"));
        if (color) next.color = color;
        const highlight = attr(props.find((child) => tagName(child) === "highlight"), "val");
        if (highlight) next.highlight = highlight;
        const fonts = props.find((child) => tagName(child) === "rFonts");
        const font = attr(fonts, "ascii") ?? attr(fonts, "hAnsi");
        if (font) next.font = font;
      }
      if (kids.some((child) => tagName(child) === "drawing")) {
        const blob = JSON.stringify(kids);
        const embed = blob.match(/"@_embed":"([^"]+)"/);
        if (embed?.[1] && rels.get(embed[1])) images.push(rels.get(embed[1]) as string);
      }
      const text =
        kids
          .map((child) => {
            const childName = tagName(child);
            if (childName === "t" || childName === "instrText") return textOf(child);
            if (childName === "br" || childName === "cr") return "\n";
            if (childName === "tab") return "\t";
            return "";
          })
          .join("");
      if (text) {
        runs.push({
          text,
          bold: Boolean(next.bold),
          italic: Boolean(next.italic),
          underline: Boolean(next.underline),
          font: next.font ?? null,
          color: next.color ?? null,
          highlight: next.highlight ?? null,
          href: next.href ?? null,
          anchor: next.anchor ?? null,
          internalId: null,
          unresolved: false,
        });
      }
      continue;
    }
    if (["ins", "del", "smartTag", "sdt", "sdtContent", "fldSimple", "p"].includes(name)) {
      collectText(childrenOf(node), runs, inherited, rels, images);
    }
  }
}

function paragraphFrom(node: unknown, index: number, rels: Map<string, string>, styles: Map<string, unknown[]>): RichParagraph {
  const kids = childrenOf(node);
  const pPr = kids.find((child) => tagName(child) === "pPr");
  const pKids = pPr ? childrenOf(pPr) : [];
  const style = attr(pKids.find((child) => tagName(child) === "pStyle"), "val");
  const styleKids = style ? (styles.get(style) ?? []) : [];
  const stylePPr = styleKids.find((child) => tagName(child) === "pPr");
  const stylePKids = stylePPr ? childrenOf(stylePPr) : [];
  const fill = hex(attr(pKids.find((child) => tagName(child) === "shd"), "fill") ?? attr(stylePKids.find((child) => tagName(child) === "shd"), "fill"));
  const borderNode = pKids.find((child) => tagName(child) === "pBdr");
  const border = hex(attr(borderNode ? childrenOf(borderNode).find((child) => tagName(child) === "left") : null, "color"));
  const indentTwip = attr(pKids.find((child) => tagName(child) === "ind"), "left") ?? attr(stylePKids.find((child) => tagName(child) === "ind"), "left");
  const numPr = pKids.find((child) => tagName(child) === "numPr");
  const ilvlRaw = attr(numPr ? childrenOf(numPr).find((child) => tagName(child) === "ilvl") : null, "val");
  const heading = style === "Heading1" ? 1 : style === "Heading2" ? 2 : style === "Heading3" ? 3 : null;
  const runs: RichRun[] = [];
  const imageIds: string[] = [];
  collectText(kids, runs, {}, rels, imageIds);
  const bookmark = kids
    .filter((child) => tagName(child) === "bookmarkStart")
    .map((item) => attr(item, "name"))
    .find((name) => name && name.startsWith("_")) ?? null;
  return {
    id: `p${index}`,
    text: runs.map((run) => run.text).join(""),
    style,
    heading,
    fill,
    border,
    indentPt: indentTwip ? Number(indentTwip) / 20 : null,
    listLevel: ilvlRaw != null ? Number(ilvlRaw) : null,
    kind: "body",
    label: null,
    runs,
    imageIds,
    bookmark,
  };
}

function walkTables(nodes: unknown, out: unknown[]): void {
  for (const node of asArray(nodes as unknown[])) {
    if (tagName(node) === "tbl") {
      for (const tr of childrenOf(node).filter((child) => tagName(child) === "tr")) {
        for (const tc of childrenOf(tr).filter((child) => tagName(child) === "tc")) {
          for (const p of childrenOf(tc).filter((child) => tagName(child) === "p")) out.push(p);
          walkTables(childrenOf(tc), out);
        }
      }
    } else {
      walkTables(childrenOf(node), out);
    }
  }
}

function parseRels(xml: string): Map<string, string> {
  const parsed = parser.parse(xml) as unknown[];
  const root = findFirst(parsed, "Relationships") ?? parsed[0];
  const map = new Map<string, string>();
  for (const rel of childrenOf(root).filter((child) => tagName(child) === "Relationship")) {
    const id = attr(rel, "Id");
    const target = attr(rel, "Target");
    if (id && target) map.set(id, target);
  }
  return map;
}

function parseStyles(xml: string | undefined): Map<string, unknown[]> {
  const map = new Map<string, unknown[]>();
  if (!xml) return map;
  const parsed = parser.parse(xml) as unknown[];
  const root = findFirst(parsed, "styles") ?? parsed[0];
  for (const style of childrenOf(root).filter((child) => tagName(child) === "style")) {
    const id = attr(style, "styleId");
    if (id) map.set(id, childrenOf(style));
  }
  return map;
}

function mimeFor(name: string): string {
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  if (name.endsWith(".webp")) return "image/webp";
  if (name.endsWith(".gif")) return "image/gif";
  return "application/octet-stream";
}

function googleDocId(url: string): string | null {
  const match = url.match(/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/);
  return match?.[1] ?? null;
}

export function readDocx(bytes: Uint8Array): OoxmlDoc {
  if (bytes.byteLength < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error("That file is not a Word document.");
  }
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error("That file is over 4.5 MB.");
  }
  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(bytes);
  } catch {
    throw new Error("That Word file could not be opened.");
  }
  const names = Object.keys(unzipped);
  if (names.length > MAX_ZIP_ENTRIES) throw new Error("That Word file has too many parts.");
  let total = 0;
  for (const name of names) {
    if (name.includes("..") || name.startsWith("/") || name.includes("\\")) {
      throw new Error("That Word file has an unsafe path.");
    }
    total += unzipped[name]?.byteLength ?? 0;
    if (total > MAX_DECOMPRESSED_BYTES) throw new Error("That Word file is too large after opening.");
  }
  const documentXml = unzipped["word/document.xml"];
  if (!documentXml) throw new Error("That Word file is missing the document body.");
  const decoder = new TextDecoder();
  const rels = parseRels(decoder.decode(unzipped["word/_rels/document.xml.rels"] ?? new Uint8Array()));
  const styles = parseStyles(unzipped["word/styles.xml"] ? decoder.decode(unzipped["word/styles.xml"]) : undefined);
  let parsed: unknown[];
  try {
    parsed = parser.parse(decoder.decode(documentXml)) as unknown[];
  } catch {
    throw new Error("That Word file has a damaged document body.");
  }
  const document = findFirst(parsed, "document") ?? parsed[0];
  const body = childrenOf(document).find((child) => tagName(child) === "body");
  if (!body) throw new Error("That Word file has a damaged document body.");
  const rawParas: unknown[] = childrenOf(body).filter((child) => tagName(child) === "p");
  walkTables(childrenOf(body), rawParas);
  const paragraphs = rawParas.map((node, index) => paragraphFrom(node, index, rels, styles));
  const bookmarks: Record<string, string> = {};
  for (const paragraph of paragraphs) {
    if (paragraph.bookmark) bookmarks[paragraph.bookmark] = paragraph.id;
  }
  const images: RawImage[] = [];
  for (const [rid, target] of rels) {
    if (!target.startsWith("media/")) continue;
    const path = `word/${target}`;
    const data = unzipped[path];
    if (!data) continue;
    images.push({ id: rid, name: target.replace(/^media\//, ""), mime: mimeFor(target), bytes: data });
  }
  const comments: string[] = [];
  if (unzipped["word/comments.xml"]) {
    const commentXml = parser.parse(decoder.decode(unzipped["word/comments.xml"])) as Xml;
    const blob = JSON.stringify(commentXml);
    if (blob.length > 2) comments.push("This file still contains comments. Resolve or copy them into the document before export.");
  }
  const tracked: string[] = [];
  const docText = decoder.decode(documentXml);
  if (/<w:ins[\s>]/.test(docText) || /<w:del[\s>]/.test(docText)) {
    tracked.push("This file still contains tracked changes. Accept or copy them into the document before export.");
  }
  const sourceDocIds = [...new Set([...rels.values()].map(googleDocId).filter((id): id is string => Boolean(id)))];
  return { paragraphs, bookmarks, images, comments, trackedChanges: tracked, sourceDocIds };
}

export function resolveInternalId(href: string | null, anchor: string | null, bookmarks: Record<string, string>): string | null {
  if (anchor) {
    const key = anchor.startsWith("_") ? anchor : `_${anchor.replace(/^h\./, "")}`;
    return bookmarks[key] ?? bookmarks[anchor] ?? null;
  }
  if (!href) return null;
  const heading = href.match(/#heading=h\.([A-Za-z0-9_-]+)/);
  if (heading) return bookmarks[`_${heading[1]}`] ?? null;
  const hash = href.match(/#(_[A-Za-z0-9_-]+)$/);
  if (hash) return bookmarks[hash[1]] ?? null;
  return null;
}

export function isSafeHref(href: string | null): boolean {
  if (!href) return false;
  return /^https?:\/\//i.test(href);
}
