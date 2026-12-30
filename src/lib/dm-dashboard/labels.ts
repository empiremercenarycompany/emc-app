const EMOJI = /^[\p{Extended_Pictographic}\p{Emoji_Presentation}\uFE0F\u200D⏱🎵🎯▶►]+\s*/u;

export function normalizeLabel(value: string): string {
  return value.replace(EMOJI, "").replace(/\s+/g, " ").trim().toLowerCase();
}

export function stripLabel(text: string, labels: string[]): { label: string; rest: string } | null {
  const trimmed = text.replace(EMOJI, "").trim();
  const lower = trimmed.toLowerCase();
  for (const label of labels) {
    const key = label.toLowerCase();
    if (lower === key || lower.startsWith(`${key}:`) || lower.startsWith(`${key} ·`) || lower.startsWith(`${key} -`)) {
      const rest = trimmed.slice(label.length).replace(/^[:·.\-\s]+/, "").trim();
      return { label, rest };
    }
  }
  return null;
}

export function hex(value: string | null | undefined): string | null {
  if (!value) return null;
  const clean = value.replace(/^#/, "").trim();
  if (!/^[0-9a-f]{6}$/i.test(clean)) return null;
  return clean.toUpperCase();
}

export function isPlaceholder(value: string | null | undefined): boolean {
  if (!value) return true;
  return /not described in any source|fill in after the session|^\(fill in/i.test(value.trim());
}

export function splitList(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .split(/,| and /i)
    .map((part) => part.replace(/\.$/, "").trim())
    .filter((part) => part && !/^none$/i.test(part));
}
