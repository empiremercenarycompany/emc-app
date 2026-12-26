import { describe, expect, it } from "vitest";
import { hasSupabaseAuthCookie, isStaticAssetPath, shouldRefreshSession } from "./session-refresh";

describe("session refresh", () => {
  it("skips static assets that used to pay for a Supabase getUser round-trip", () => {
    for (const path of [
      "/favicon.ico",
      "/favicon.png",
      "/robots.txt",
      "/manifest.webmanifest",
      "/fonts/corleone/Corleone-Regular.woff2",
      "/images/gazette-banner.jpg",
      "/brand/EMC_logo_small-mark_2026-11-13_FINAL.svg",
      "/art/header-band-placeholder.jpg",
      "/icons/icon-192.png",
      "/_next/static/chunk.js",
    ]) {
      expect(isStaticAssetPath(path)).toBe(true);
      expect(shouldRefreshSession(path, [{ name: "sb-example-auth-token" }])).toBe(false);
    }
  });

  it("still refreshes a signed-in player route", () => {
    expect(isStaticAssetPath("/goals")).toBe(false);
    expect(shouldRefreshSession("/goals", [{ name: "sb-example-auth-token" }])).toBe(true);
    expect(shouldRefreshSession("/work", [{ name: "sb-example-auth-token.0" }])).toBe(true);
  });

  it("skips the auth network call when the request has no session cookie", () => {
    expect(hasSupabaseAuthCookie([])).toBe(false);
    expect(shouldRefreshSession("/", [])).toBe(false);
    expect(shouldRefreshSession("/sign-in", [{ name: "theme" }])).toBe(false);
  });
});
