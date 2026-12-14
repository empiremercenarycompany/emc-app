/**
 * Wanderlust draft gate.
 * This is not BILLING_WANDERLUST_ENABLED. That flag is the Company membership add-on.
 * Only the exact strings "true" and "1" turn the pages on.
 * Unset, empty, "false", and anything else stay off, including local dev and production.
 * Middleware and the Node server must agree, so this does not look at NODE_ENV.
 */

export function isWanderlustPath(pathname: string): boolean {
  const path = (pathname.split("?")[0] ?? "").split("#")[0] ?? "";
  return path === "/wanderlust" || path.startsWith("/wanderlust/");
}

function explicitFlag(value: string | undefined): boolean | null {
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  return null;
}

export function wanderlustMvpEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return explicitFlag(env.WANDERLUST_MVP_ENABLED) === true;
}

/** Database calls stay off until someone applies the draft schema on purpose. */
export function wanderlustUseDatabase(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.WANDERLUST_USE_DB === "true" || env.WANDERLUST_USE_DB === "1";
}

/** Sample claims live in a browser cookie. Production stays read-only without the database. */
export function wanderlustFixtureWritesAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  if (wanderlustUseDatabase(env)) return false;
  if (env.NODE_ENV === "production" || env.VERCEL_ENV === "production") return false;
  return env.NODE_ENV === "development" || env.NODE_ENV === "test";
}

export function wanderlustRequestAllowed(pathname: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!isWanderlustPath(pathname)) return true;
  return wanderlustMvpEnabled(env);
}

/** Same words as the Company missing page, without the draft. */
export function wanderlustClosedHtml(): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Missing page</title></head><body><main><h1>Missing page</h1><p>That path is not in the Company book.</p></main></body></html>`;
}

/** Same-origin Wanderlust path only. Anything else returns the schedule. */
export function safeWanderlustPath(value: string | null | undefined): string {
  const text = (value ?? "").trim();
  if (!text.startsWith("/") || text.startsWith("//") || text.includes("\\") || text.includes("..")) return "/wanderlust";
  const path = (text.split("?")[0] ?? "").split("#")[0] ?? "";
  if (path !== "/wanderlust" && !path.startsWith("/wanderlust/")) return "/wanderlust";
  return text;
}
