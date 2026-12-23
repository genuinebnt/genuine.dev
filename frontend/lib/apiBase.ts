// Its own module, free of Next imports, so code that only needs the base URL (the editor's
// WASM loader, and the codec benchmark that bundles it outside Next) doesn't pull in the
// framework with it.

/** The API as a browser reaches it: the base of every address put in a page, such as a feed link. In development that is
 *  `localhost`, the page's own host: the owner's cookie is not sent to `127.0.0.1` from there. */
export const BROWSER_API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

/** The API's base URL for requests, never for links: server-side (SSR) it is the backend's inner address (in prod:
 *  http://backend:3001), which no reader can open; client-side it is the public URL (in prod: "" → same-origin via Caddy). */
export const API =
  typeof window === "undefined"
    ? (process.env.API_INTERNAL_URL ?? "http://127.0.0.1:3001")
    : BROWSER_API;
