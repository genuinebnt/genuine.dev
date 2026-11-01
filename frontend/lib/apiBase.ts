// Its own module, free of Next imports, so code that only needs the base URL (the editor's
// WASM loader, and the codec benchmark that bundles it outside Next) doesn't pull in the
// framework with it.

/** The API's base URL. Server-side (SSR) reaches the backend directly (in prod:
 *  http://backend:3001); client-side uses the public URL (in prod: "" → same-origin via Caddy). */
export const API =
  typeof window === "undefined"
    ? (process.env.API_INTERNAL_URL ?? "http://127.0.0.1:3001")
    : (process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001");
