/* EMC shell cache. Offline log sync is not implemented. */
const CACHE = "emc-shell-v7";
const SHELL = ["/", "/offline", "/sign-in", "/about", "/dice", "/library", "/manifest.webmanifest", "/favicon.png", "/favicon.ico", "/brand/EMC_logo_master-app-mark-dark_2026-11-13_FINAL.svg", "/brand/EMC_logo_small-mark_2026-11-13_FINAL.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // The Sirath is network-only. Do not cache entries, facts, or the review queue.
  if (url.pathname === "/sirath" || url.pathname.startsWith("/sirath/") || url.pathname.startsWith("/dm/sirath")) {
    event.respondWith(fetch(request));
    return;
  }
  // Server actions and route refreshes must hit the network. A cached page
  // response on the first post surfaces as a page change error.
  if (
    request.headers.get("RSC") === "1" ||
    request.headers.get("Next-Action") ||
    request.headers.get("Next-Router-Prefetch") ||
    url.searchParams.has("_rsc") ||
    url.pathname.startsWith("/_next/") ||
    url.pathname.startsWith("/api/")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    // Auth redirects must stay browser navigations. Following them here keeps
    // the address bar on /auth/callback after the session already opened.
    if (url.pathname.startsWith("/auth/")) return;
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE);
        return (await cache.match(request)) || (await cache.match("/offline")) || (await cache.match("/")) || Response.error();
      }),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const fetched = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || fetched;
    }),
  );
});
