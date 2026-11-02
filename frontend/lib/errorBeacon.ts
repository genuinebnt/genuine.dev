import { API } from "./apiBase";

export type BrowserErrorKind = "render" | "window" | "promise";

/** The server stores at most this much of each; it also caps the body at 8 KB. */
const MESSAGE_LIMIT = 300;
const STACK_LIMIT = 1500;

export type BeaconBody = { message: string; page: string; kind: BrowserErrorKind; stack: string | null };

/** What the server is sent for a crash: the words, the page *path* and a short stack. Nothing else. */
export function beaconBody(error: unknown, kind: BrowserErrorKind, pathname: string): BeaconBody {
  const isError = error instanceof Error;
  const message = (isError ? error.message : String(error)).slice(0, MESSAGE_LIMIT);
  return {
    message: message || "Unknown error",
    page: pathname,
    kind,
    stack: isError && error.stack ? error.stack.slice(0, STACK_LIMIT) : null,
  };
}

/** A crash loop would send the same report on every render; once per page load is enough. */
const sent = new Set<string>();

/** Tells the server about a crash. Fire and forget: reporting must never throw or slow the page. */
export function reportBrowserError(error: unknown, kind: BrowserErrorKind): void {
  if (typeof window === "undefined") return;
  const body = beaconBody(error, kind, window.location.pathname);
  const key = `${kind}|${body.page}|${body.message}`;
  if (sent.has(key)) return;
  sent.add(key);
  try {
    void fetch(`${API}/api/errors`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      credentials: "omit",
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Offline or blocked: nothing to do about a failing error report.
  }
}
