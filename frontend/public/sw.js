/*
 * genuine.dev service worker.
 *
 * Strategy:
 *  - Navigations: network-first (a blog must never serve stale posts), falling back
 *    to the cached page, then to the /offline shell, which is saved whole on install.
 *  - Static build assets (/_next/static, icons, fonts): cache-first — they're
 *    content-hashed, so they can be cached indefinitely.
 *  - Everything else (API, admin): straight to the network, never cached.
 */
const VERSION = "v1";
const PAGE_CACHE = `pages-${VERSION}`;
const ASSET_CACHE = `assets-${VERSION}`;
const OFFLINE_URL = "/offline";

/**
 * Saves the offline page with every build file its HTML names. A first visit loads its own files before this worker takes
 * over and never touches the offline page's, so without them the saved page would break as soon as it runs.
 */
async function saveOfflinePage() {
  const response = await fetch(OFFLINE_URL, { cache: "reload" });
  if (!response.ok) throw new Error(`${OFFLINE_URL} answered ${response.status}`);
  const html = await response.clone().text();
  const files = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)<>]+/g))];
  await (await caches.open(ASSET_CACHE)).addAll(files);
  await (await caches.open(PAGE_CACHE)).put(OFFLINE_URL, response);
}

self.addEventListener("install", (event) => {
  event.waitUntil(saveOfflinePage().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !k.endsWith(VERSION)).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

/** Content-hashed build output + icons are safe to cache forever. */
function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/favicon.ico"
  );
}

/** Admin + API must always hit the network — never serve them from a cache. */
function isNeverCached(url) {
  return url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin");
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isNeverCached(url)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // A server error (a deploy restarting the site) must not replace the copy a reader saved.
          if (!response.ok) return response;
          const copy = response.clone();
          caches.open(PAGE_CACHE).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(async () => (await caches.match(request)) ?? (await caches.match(OFFLINE_URL))),
    );
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then((response) => {
            if (!response.ok) return response;
            const copy = response.clone();
            caches.open(ASSET_CACHE).then((cache) => cache.put(request, copy));
            return response;
          }),
      ),
    );
  }
});
