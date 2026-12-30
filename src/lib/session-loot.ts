/** Session loot batches, review export, and CSV helpers. */

export type LootExportRow = {
  line_id: string;
  batch_id: string;
  session_slug: string;
  session_date: string;
  title: string;
  line_key: string;
  kind: string;
  item_name: string;
  quantity: string;
  coin_kind: string;
  cp: string;
  sp: string;
  ep: string;
  gp: string;
  pp: string;
  owner_type: string;
  owner_name: string;
  character_id: string;
  squad_id: string;
  applied_ref: string;
  status: string;
  source_quote: string;
  source_time: string;
  award_quote: string;
  award_time: string;
  acceptance_quote: string;
  acceptance_time: string;
  image_url: string;
  image_path: string;
  dndbeyond_url: string;
  dndbeyond_kind: string;
};

export const LOOT_EXPORT_COLUMNS: { key: keyof LootExportRow; label: string }[] = [
  { key: "line_id", label: "line_id" },
  { key: "batch_id", label: "batch_id" },
  { key: "session_slug", label: "session_slug" },
  { key: "session_date", label: "session_date" },
  { key: "title", label: "title" },
  { key: "line_key", label: "line_key" },
  { key: "kind", label: "kind" },
  { key: "item_name", label: "item_name" },
  { key: "quantity", label: "quantity" },
  { key: "coin_kind", label: "coin_kind" },
  { key: "cp", label: "cp" },
  { key: "sp", label: "sp" },
  { key: "ep", label: "ep" },
  { key: "gp", label: "gp" },
  { key: "pp", label: "pp" },
  { key: "owner_type", label: "owner_type" },
  { key: "owner_name", label: "owner_name" },
  { key: "character_id", label: "character_id" },
  { key: "squad_id", label: "squad_id" },
  { key: "applied_ref", label: "applied_ref" },
  { key: "status", label: "status" },
  { key: "source_quote", label: "source_quote" },
  { key: "source_time", label: "source_time" },
  { key: "award_quote", label: "award_quote" },
  { key: "award_time", label: "award_time" },
  { key: "acceptance_quote", label: "acceptance_quote" },
  { key: "acceptance_time", label: "acceptance_time" },
  { key: "image_url", label: "image_url" },
  { key: "image_path", label: "image_path" },
  { key: "dndbeyond_url", label: "dndbeyond_url" },
  { key: "dndbeyond_kind", label: "dndbeyond_kind" },
];

function csvCell(value: string): string {
  let text = value.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (/^[=+\-@\t]/.test(text)) text = `'${text}`;
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function text(value: unknown): string {
  if (value == null) return "";
  return String(value);
}

export function lootExportCsv(rows: LootExportRow[]): string {
  const header = LOOT_EXPORT_COLUMNS.map((column) => csvCell(column.label)).join(",");
  const lines = rows.map((row) => LOOT_EXPORT_COLUMNS.map((column) => csvCell(row[column.key])).join(","));
  return `\uFEFF${[header, ...lines].join("\n")}\n`;
}

export function lootExportJson(rows: LootExportRow[]): string {
  return `${JSON.stringify(rows, null, 2)}\n`;
}

export function lootExportRowFromRecord(input: {
  line: Record<string, unknown>;
  batch: Record<string, unknown>;
  ownerName: string;
}): LootExportRow {
  const { line, batch, ownerName } = input;
  return {
    line_id: text(line.id),
    batch_id: text(batch.id),
    session_slug: text(batch.session_slug),
    session_date: text(batch.session_date),
    title: text(batch.title),
    line_key: text(line.line_key),
    kind: text(line.kind),
    item_name: text(line.item_name),
    quantity: text(line.quantity),
    coin_kind: text(line.coin_kind),
    cp: text(line.cp ?? 0),
    sp: text(line.sp ?? 0),
    ep: text(line.ep ?? 0),
    gp: text(line.gp ?? 0),
    pp: text(line.pp ?? 0),
    owner_type: text(line.owner_type),
    owner_name: ownerName,
    character_id: text(line.character_id),
    squad_id: text(line.squad_id),
    applied_ref: text(line.applied_ref),
    status: text(line.status),
    source_quote: text(line.source_quote),
    source_time: text(line.source_time),
    award_quote: text(line.award_quote),
    award_time: text(line.award_time),
    acceptance_quote: text(line.acceptance_quote),
    acceptance_time: text(line.acceptance_time),
    image_url: text(line.image_url),
    image_path: text(line.image_path),
    dndbeyond_url: text(line.dndbeyond_url),
    dndbeyond_kind: text(line.dndbeyond_kind),
  };
}

export function httpsUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function dndBeyondUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (!httpsUrl(trimmed)) return false;
  try {
    const host = new URL(trimmed).hostname.toLowerCase();
    return host === "dndbeyond.com" || host === "www.dndbeyond.com";
  } catch {
    return false;
  }
}

export function lootLineUrlError(line: Record<string, unknown>): string | null {
  const image = typeof line.image_url === "string" ? line.image_url : "";
  const beyond = typeof line.dndbeyond_url === "string" ? line.dndbeyond_url : "";
  const kind = typeof line.dndbeyond_kind === "string" ? line.dndbeyond_kind.trim() : "";
  if (!httpsUrl(image)) return "Image URL must use https.";
  if (!dndBeyondUrl(beyond)) return "D&D Beyond URL must be an https dndbeyond.com link.";
  if (beyond.trim() && kind !== "official" && kind !== "homebrew") {
    return "Mark the D&D Beyond link official or homebrew.";
  }
  if (!beyond.trim() && kind) return "A D&D Beyond mark needs a D&D Beyond URL.";
  return null;
}

export function parseLootBatches(raw: string): { batches: unknown[] } | { error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "That is not valid JSON." };
  }
  const batches = Array.isArray(parsed) ? parsed : [parsed];
  if (batches.length === 0) return { error: "Paste one session list, or an array of lists." };
  for (const batch of batches) {
    if (!batch || typeof batch !== "object" || Array.isArray(batch)) {
      return { error: "Each session list must be a JSON object." };
    }
    const row = batch as Record<string, unknown>;
    if (typeof row.session_slug !== "string" || !row.session_slug.trim()) {
      return { error: "Each session list needs a session_slug." };
    }
    if (typeof row.session_date !== "string" || !row.session_date.trim()) {
      return { error: "Each session list needs a session_date." };
    }
    if (row.lines != null && !Array.isArray(row.lines)) {
      return { error: "lines must be an array." };
    }
    for (const line of Array.isArray(row.lines) ? row.lines : []) {
      if (!line || typeof line !== "object" || Array.isArray(line)) {
        return { error: "Each loot line must be a JSON object." };
      }
      const urlError = lootLineUrlError(line as Record<string, unknown>);
      if (urlError) return { error: urlError };
    }
  }
  return { batches };
}
