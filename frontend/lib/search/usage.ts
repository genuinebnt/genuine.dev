import { DAY_MS } from "../dates";

/**
 * What the reader opens from the palette, kept only in their browser. Opening a
 * page or running a command raises it the next time (frecency: frequent and
 * recent), and the latest opened posts head the list before anything is typed.
 */

const KEY = "folio:palette-usage";
const KEEP = 60;
const HALF_LIFE_MS = 14 * DAY_MS;

export type UsageEntry = { id: string; count: number; last: number };

export function readUsage(): UsageEntry[] {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    if (!Array.isArray(stored)) return [];
    return stored.filter(
      (e): e is UsageEntry => !!e && typeof e.id === "string" && typeof e.count === "number" && typeof e.last === "number",
    );
  } catch {
    return [];
  }
}

/** Counts one more use of `id` at `now`, keeping the most recently used `KEEP` entries. */
export function withUse(entries: UsageEntry[], id: string, now: number): UsageEntry[] {
  const existing = entries.find((e) => e.id === id);
  const updated = { id, count: (existing?.count ?? 0) + 1, last: now };
  return [updated, ...entries.filter((e) => e.id !== id)].sort((a, b) => b.last - a.last).slice(0, KEEP);
}

export function recordUse(id: string, now = Date.now()): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(withUse(readUsage(), id, now)));
  } catch {
    // Storage blocked (private mode): the palette works without its memory.
  }
}

/** Uses weighted by how long ago the last one was; the weight halves every two weeks. */
export function frecency(entry: UsageEntry | undefined, now: number): number {
  if (!entry) return 0;
  return entry.count * 0.5 ** (Math.max(0, now - entry.last) / HALF_LIFE_MS);
}

/** Ids used before, most frecent first, restricted to those starting with `prefix`. */
export function topUsed(entries: UsageEntry[], prefix: string, now: number, limit: number): string[] {
  return entries
    .filter((e) => e.id.startsWith(prefix))
    .sort((a, b) => frecency(b, now) - frecency(a, now))
    .slice(0, limit)
    .map((e) => e.id);
}
