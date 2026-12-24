/*
 * genuine.dev service worker.
 *
 * Strategy:
 *  - Navigations: network-first (a blog must never serve stale posts), falling back
 *    to the cached page, then to the /offline shell, which is saved whole on install and again once a day.
 *  - Static build assets (/_next/static, icons): one that is kept here comes from here; the browser
 *    gets any other itself, and a copy is kept beside that. A page never waits for this worker to
 *    download something: on the iPhone such a file could stay on its way for good.
 *  - The page for when the site cannot answer, and the drawing of the theme that is on: asked for anew, and kept for when
 *    the whole server is gone, gateway and all.
 *  - Everything else (API, admin): straight to the network, never cached.
 */
const VERSION = "v1";
const PAGE_CACHE = `pages-${VERSION}`;
const ASSET_CACHE = `assets-${VERSION}`;
const BACKUP_CACHE = `backup-${VERSION}`;
const OFFLINE_URL = "/offline";
const BACKUP_URL = "/unavailable";
const BACKUP_FILES = "/_next/static/backup/";

/**
 * Saves the offline page with every build file its HTML names, and with `files`: what a page has found out that it loads as it runs. A first
 * visit loads its own files before this worker takes over and never touches the offline page's, so without them the saved page would break
 * as soon as it runs.
 */
async function saveOfflinePage(files = []) {
  const response = await fetch(OFFLINE_URL, { cache: "reload" });
  if (!response.ok) throw new Error(`${OFFLINE_URL} answered ${response.status}`);
  const html = await response.clone().text();
  const named = html.match(/\/_next\/static\/[^"'\\\s)<>]+/g) ?? [];
  const wanted = new Set([...named, ...files].map((file) => new URL(file, self.location.origin).href));
  await Promise.all([...wanted].map(keepAsset));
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

/**
 * Keeps the page the gateway gives while the site cannot answer, with what draws `theme` on it. What cannot be fetched now leaves the
 * copy as it was.
 */
async function keepBackupPage(theme) {
  const files = theme ? (await (await fetch(`${BACKUP_FILES}files.json`)).json())[theme] ?? [] : [];
  const wanted = [BACKUP_URL, ...files.map((file) => BACKUP_FILES + file)];
  const answers = await Promise.all(wanted.map((address) => fetch(address, { cache: "no-cache" })));
  if (answers.some((answer) => !answer.ok)) return;
  await caches.delete(BACKUP_CACHE);
  const cache = await caches.open(BACKUP_CACHE);
  await Promise.all(wanted.map((address, index) => cache.put(address, answers[index])));
}

/** Pages ask for this once a day (`lib/backup/keep.ts`), so what is kept has the theme that is on. */
self.addEventListener("message", (event) => {
  if (event.data?.type !== "keep-pages") return;
  const { theme, files } = event.data;
  event.waitUntil(Promise.allSettled([keepBackupPage(theme), saveOfflinePage(files)]));
});

/** Whether the answer is from the gateway or from what stands in front of it, because nobody behind them gave one. */
const isAway = ({ status }) => (status >= 502 && status <= 504) || (status >= 520 && status <= 530);

/** An article or a part of a series: something to read, as against a list that would look open and lead nowhere. */
const isReading = ({ pathname }) => /^\/(writing|series|til|wiki)\/./.test(pathname);

/**
 * What a reader gets for a page the site did not give. A copy they have is better than any message, but while the owner has closed the
 * site only for what they were reading. Without the gateway's own page, the kept one stands in for the one Cloudflare would show.
 */
async function insteadOf(response, request, url) {
  const state = response.headers.get("X-Site-State");
  const saved = state === "closed" && !isReading(url) ? undefined : await savedPage(request);
  return saved ?? (state ? response : ((await caches.match(BACKUP_URL)) ?? response));
}

const savedPage = async (request) => {
  // The page asks for its files next, and there is nobody else to answer.
  await keptAssetsRead;
  return caches.match(request);
};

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

/** What the asset cache holds, as a request has to be answered or left to the browser at once, before a cache can be asked. */
const keptAssets = new Set();
const keptAssetsRead = caches
  .open(ASSET_CACHE)
  .then((cache) => cache.keys())
  .then((requests) => requests.forEach((request) => keptAssets.add(request.url)))
  .catch(() => undefined);

async function keepAsset(address) {
  await keptAssetsRead;
  if (keptAssets.has(address)) return;
  await (await caches.open(ASSET_CACHE)).add(address);
  keptAssets.add(address);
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
          if (isAway(response)) return insteadOf(response, request, url);
          // A server error (a deploy restarting the site) must not replace the copy a reader saved.
          if (!response.ok) return response;
          const copy = response.clone();
          caches.open(PAGE_CACHE).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(async () => (await savedPage(request)) ?? caches.match(OFFLINE_URL)),
    );
    return;
  }

  // Some of these keep their names from version to version, so a kept one is only for when there is no other.
  if (url.pathname.startsWith(BACKUP_FILES)) {
    const kept = async (otherwise) => (await caches.match(request)) ?? otherwise;
    event.respondWith(fetch(request).then((response) => (response.ok ? response : kept(response)), () => kept(Response.error())));
    return;
  }

  if (isStaticAsset(url)) {
    if (keptAssets.has(url.href)) event.respondWith(caches.match(request).then((copy) => copy ?? fetch(request)));
    else event.waitUntil(keepAsset(url.href));
  }
});
