import { cache } from "react";
import { API } from "../apiBase";
import { UNREACHABLE } from "../apiFailure";
import { readServerTiming, unionLength, type Span } from "./timing";

/** How long a page waits for the API. After it the reader is told, where a server that hangs would leave an empty page for minutes. */
const PAGE_PATIENCE_MS = 10_000;
/** The same for what the proxy asks before a page is made at all; without an answer the site is served without it. */
export const PROXY_PATIENCE_MS = 2_000;

/** One answer of the API a page waited for while it was made on the server. */
type Answer = Span & { database: number };

/** Those of the page being made: `cache` keeps one list for each request, and none outside of one. */
const answers = cache((): Answer[] => []);

/**
 * Asks the API for something a page shows, always for its newest state. On the server it also notes how long the database took,
 * which the page's own time could not tell from the rest.
 */
export async function askApi(path: string, init?: RequestInit): Promise<Response> {
  const onServer = typeof window === "undefined";
  const start = performance.now();
  const response = await fetch(`${API}${path}`, { cache: "no-store", signal: onServer ? AbortSignal.timeout(PAGE_PATIENCE_MS) : undefined, ...init }).catch((error: Error) => {
    throw onServer ? Object.assign(error, { digest: UNREACHABLE }) : error;
  });
  if (onServer) {
    answers().push({ start, end: performance.now(), database: readServerTiming(response.headers.get("server-timing"))?.database ?? 0 });
  }
  return response;
}

/** How long the page waited for the database, of the time it waited for the API: answers that came side by side count once. */
export function databaseWait(): number {
  const waited = answers();
  const asked = waited.reduce((sum, { start, end }) => sum + end - start, 0);
  if (asked === 0) return 0;
  return (unionLength(waited) * waited.reduce((sum, { database }) => sum + database, 0)) / asked;
}
