/** Posts this device can still open: pages the service worker cached while online. */
export type SavedPage = { href: string; title: string };

const PAGE_CACHE_PREFIX = "pages-";
const SITE_SUFFIX = / — genuine\.dev$/;

/** Reads the title from a cached page's HTML, so the offline list names posts instead of showing addresses. */
function titleOf(html: string): string | null {
  const title = new DOMParser().parseFromString(html, "text/html").title.replace(SITE_SUFFIX, "").trim();
  return title || null;
}

/** Cached post pages, or nothing when the Cache API is unavailable (private windows, old browsers). */
export async function listSavedPosts(): Promise<SavedPage[]> {
  if (!("caches" in window)) return [];
  const names = (await caches.keys()).filter((name) => name.startsWith(PAGE_CACHE_PREFIX));
  const found = new Map<string, SavedPage>();
  for (const name of names) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      const { pathname } = new URL(request.url);
      if (!pathname.startsWith("/writing/") || found.has(pathname)) continue;
      const response = await cache.match(request);
      const title = response ? titleOf(await response.text()) : null;
      if (title) found.set(pathname, { href: pathname, title });
    }
  }
  return [...found.values()];
}
