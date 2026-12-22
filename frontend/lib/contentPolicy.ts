import { BROWSER_API } from "./apiBase";
import { SITE_URL } from "./site";

/** Carries the page's nonce from the proxy to the root layout, which puts it on the inline scripts it writes. */
export const NONCE_HEADER = "x-nonce";

export const POLICY_HEADER = "Content-Security-Policy";

/** The editor's preview frames this one page; no other page may be framed. */
const FRAMED_BY_THE_EDITOR = "/draft-preview";

/**
 * Cloudflare serves the live site and adds its Web Analytics script to every page on the way out, so it never shows up in
 * development. Only that script's own folder is allowed; it reports to `/cdn-cgi/rum` on the site itself.
 */
const CLOUDFLARE_ANALYTICS = "https://static.cloudflareinsights.com/beacon.min.js/";

/** A value nobody can guess, new for every page view. */
export const makeNonce = (): string => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));

type Where = {
  dev?: boolean;
  /** The site's own address, and the API's when it has another one (development). Live updates are sockets on either. */
  site?: string;
  api?: string;
};

/**
 * What a page may load and run. Script files come from this site (and the one Cloudflare adds), and an inline script runs only with the page's nonce, so
 * markup that slipped into a page cannot run anything: not an inline script, not `onclick=`, not another site's file.
 * No 'strict-dynamic': it would also trust any script element the site's own code puts into a page.
 */
export function contentPolicy(pathname: string, nonce: string, { dev = process.env.NODE_ENV !== "production", site = SITE_URL, api = BROWSER_API }: Where = {}): string {
  const sockets = [site, api].filter(Boolean).map((address) => new URL(address).origin.replace(/^http/, "ws"));
  return [
    "default-src 'self'",
    // 'wasm-unsafe-eval' lets the editor compile its renderer (WebAssembly), nothing else; React's development build needs eval.
    `script-src 'self' 'nonce-${nonce}' ${CLOUDFLARE_ANALYTICS} 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
    // Style attributes are all over the rendered posts and figures. Google Fonts serves the stylesheet and the font files.
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    // `blob:` is a picture the owner attached to a message to the assistant, which only their signed-in browser may read.
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https://fonts.gstatic.com",
    ["connect-src 'self'", api, ...sockets].filter(Boolean).join(" "),
    "worker-src 'self'",
    `frame-ancestors ${pathname === FRAMED_BY_THE_EDITOR ? "'self'" : "'none'"}`,
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "report-uri /api/csp-report",
  ].join("; ");
}
