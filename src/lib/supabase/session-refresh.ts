/** Paths that never need a Supabase session refresh. */
const STATIC_PREFIXES = ["/_next/", "/fonts/", "/images/", "/icons/", "/brand/", "/art/", "/portraits/"];
const STATIC_FILES = new Set([
  "/favicon.ico",
  "/favicon.png",
  "/robots.txt",
  "/manifest.webmanifest",
  "/sw.js",
  "/sirath/sketch.svg",
]);

export function isStaticAssetPath(pathname: string): boolean {
  if (STATIC_FILES.has(pathname)) return true;
  return STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/** Cookie names look like `sb-<project>-auth-token` and may be chunked as `.0`, `.1`. */
export function hasSupabaseAuthCookie(cookies: { name: string }[]): boolean {
  return cookies.some((cookie) => cookie.name.includes("-auth-token"));
}

export function shouldRefreshSession(pathname: string, cookies: { name: string }[]): boolean {
  if (isStaticAssetPath(pathname)) return false;
  return hasSupabaseAuthCookie(cookies);
}
