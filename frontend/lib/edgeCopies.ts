/**
 * Which pages Cloudflare may keep near the readers (docs/EDGE-COPIES.md). The API says the same of its answers
 * (backend `api/edge_copies.rs`) and clears both when something changes.
 */

/** Set by `docker-compose.prod.yml` when the API is able to clear the copies; without that, none may be kept. */
const KEPT = Boolean(process.env.CLOUDFLARE_ZONE_ID);

/** Read by Cloudflare alone, and not passed on to browsers. As long as the API's answers are kept. */
export const FOR_CLOUDFLARE = { name: "Cloudflare-CDN-Cache-Control", value: "public, max-age=3600, stale-while-revalidate=86400" };

/** For the browser: ask again each time. Next's own `no-store` would also stop Back from bringing a page back at once. */
export const FOR_BROWSERS = "private, no-cache";

/** The pages a reader opens, the same for each of them. A page whose address holds a secret is not here, nor is the site's status. */
const PAGES = /^\/(?:(?:writing|series|topics|wiki|til|graph|glossary|guestbook|changelog|discover|follow)(?:\/|$)|$)/;

type Asked = { method: string; pathname: string; search: string; signedIn: boolean };

/**
 * Whether the page this asks for is one that every reader gets alike. A page made for the signed-in owner can hold what only they
 * may see. One with something after `?` is a list narrowed down, which hardly two readers narrow the same way.
 */
export const mayBeKept = ({ method, pathname, search, signedIn }: Asked, kept = KEPT): boolean =>
  kept && method === "GET" && !signedIn && search === "" && PAGES.test(pathname);
