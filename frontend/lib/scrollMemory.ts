/**
 * Scroll memory: pressing Back returns to where the reader was on a page, even when the page
 * fills in after it loads (lists fetched in the browser), which the router's own restoration
 * misses. Pure helpers here; `ScrollMemory` wires them to the window.
 */

const KEY = "folio:scroll-positions";
const KEEP = 40;
/** How long to wait for a page tall enough to scroll to the remembered spot before giving up. */
export const RESTORE_GIVE_UP_MS = 2000;

export type ScrollPositions = Record<string, number>;

export function readScrollPositions(): ScrollPositions {
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as unknown;
    return stored && typeof stored === "object" && !Array.isArray(stored) ? (stored as ScrollPositions) : {};
  } catch {
    return {};
  }
}

/** `url` with the offset recorded last, dropping the oldest entries past the limit. */
export function withScrollPosition(positions: ScrollPositions, url: string, y: number): ScrollPositions {
  const { [url]: _replaced, ...others } = positions;
  return Object.fromEntries([...Object.entries(others), [url, Math.round(y)]].slice(-KEEP));
}

export function rememberScrollPosition(url: string, y: number): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(withScrollPosition(readScrollPositions(), url, y)));
  } catch {
    // Storage blocked: Back falls back to the router's own restoration.
  }
}

export type RestoreStep = { scrollTo: number | null; done: boolean };

/**
 * One tick of restoring: scroll once the page is tall enough to reach `target`, or as far as it
 * goes when waiting longer has stopped being worth it. `reachable` is the furthest offset now.
 */
export function restoreStep(target: number, reachable: number, elapsedMs: number): RestoreStep {
  if (target <= 0) return { scrollTo: null, done: true };
  if (reachable >= target) return { scrollTo: target, done: true };
  return elapsedMs >= RESTORE_GIVE_UP_MS ? { scrollTo: reachable, done: true } : { scrollTo: null, done: false };
}
