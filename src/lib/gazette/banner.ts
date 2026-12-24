import { existsSync } from "node:fs";
import path from "node:path";
import { gazetteBannerCandidate, type GazetteIssue } from "./issues";

/** Public path when the file is in `public/`, otherwise null so the SVG masthead can stand in. */
export function resolveGazetteBanner(issue?: GazetteIssue | null): string | null {
  const candidate = gazetteBannerCandidate(issue);
  if (!candidate.startsWith("/") || candidate.includes("..")) return null;
  const file = path.join(process.cwd(), "public", candidate.slice(1));
  return existsSync(file) ? candidate : null;
}
