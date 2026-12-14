import { loreSourceUrl, parseLoreBundle, playerLore, type PlayerArticle, type PlayerSection } from "@/lib/wanderlust/lore";

export type LoreLoad =
  | { status: "empty" }
  | { status: "unreadable" }
  | { status: "ready"; sections: PlayerSection[]; articles: PlayerArticle[] };

const MAX_BYTES = 200_000;

/**
 * Read the configured source and return player-visible pages only.
 * An unset URL does not fetch. The returned value never includes dm rows.
 */
export async function loadPlayerLore(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<LoreLoad> {
  const source = loreSourceUrl(env);
  if (source.kind === "unset") return { status: "empty" };
  if (source.kind === "invalid") return { status: "unreadable" };
  try {
    const response = await fetchImpl(source.url, {
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return { status: "unreadable" };
    const text = await response.text();
    if (text.length > MAX_BYTES) return { status: "unreadable" };
    const parsed = parseLoreBundle(JSON.parse(text) as unknown);
    if (!parsed) return { status: "unreadable" };
    const player = playerLore(parsed);
    return { status: "ready", sections: player.sections, articles: player.articles };
  } catch {
    return { status: "unreadable" };
  }
}
