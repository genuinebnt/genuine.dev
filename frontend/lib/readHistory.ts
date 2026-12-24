/**
 * How far this reader has read each document, kept in their own browser.
 *
 * The server never learns it. The header combines it with the published slugs from
 * `/api/nav` to draw per-area progress; the reading pages use it for "continue
 * reading" and read marks. A document counts as read at `READ_PERCENT`.
 */

import { useEffect, useMemo, useState } from "react";
import { clearPace } from "./readingPace";
import { READ_PERCENT } from "./readPercent";
import type { Place } from "./scrollMemory";

export { READ_PERCENT };
export const READ_HISTORY_EVENT = "read-history-changed";

const STORAGE_KEY = "folio-progress";
/** The earlier store: finished slugs only. Folded in once as fully read. */
const LEGACY_READ_KEY = "folio-read";

/** `percent` is the furthest the reader got (0–100), `place` where in the text that was; `updatedAt` is epoch ms. */
export type ReadEntry = { percent: number; updatedAt: number; place?: Place };
export type ReadHistory = Record<string, ReadEntry>;
export type StartedDocument = ReadEntry & { slug: string };

function parseHistory(raw: string | null): ReadHistory {
  const parsed: unknown = JSON.parse(raw ?? "{}");
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const history: ReadHistory = {};
  for (const [slug, entry] of Object.entries(parsed)) {
    const { percent, updatedAt, place } = (entry ?? {}) as Partial<ReadEntry>;
    if (typeof percent === "number" && typeof updatedAt === "number") history[slug] = { percent, updatedAt, ...(typeof place?.y === "number" && { place }) };
  }
  return history;
}

function parseLegacy(raw: string | null): string[] {
  const parsed: unknown = JSON.parse(raw ?? "[]");
  return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === "string") : [];
}

/** `history` with the legacy finished slugs added as fully read, keeping newer entries. */
export function withLegacyReads(history: ReadHistory, legacy: string[]): ReadHistory {
  const merged = { ...history };
  for (const slug of legacy) {
    if (!merged[slug]) merged[slug] = { percent: 100, updatedAt: 0 };
  }
  return merged;
}

/**
 * `history` after the reader reached `percent` of `slug` at `place`, or `null` when nothing
 * changed. Progress only moves forward, in whole percent, so scrolling back up neither loses it nor its place.
 */
export function withProgress(history: ReadHistory, slug: string, percent: number, now: number, place?: Place): ReadHistory | null {
  const reached = Math.min(100, Math.max(0, Math.floor(percent)));
  const before = history[slug];
  if (reached < Math.max(1, before?.percent ?? 0)) return null;
  // The same percent of a long article is most of a screen, so the place still moves on within it.
  if (reached === before?.percent && (!place || (before.place && before.place.y >= place.y))) return null;
  return { ...history, [slug]: { percent: reached, updatedAt: now, ...(place && { place }) } };
}

/** Started but unfinished documents, most recently read first. */
export function unfinished(history: ReadHistory, limit = Infinity): StartedDocument[] {
  return Object.entries(history)
    .filter(([, entry]) => entry.percent > 0 && entry.percent < READ_PERCENT)
    .map(([slug, entry]) => ({ slug, ...entry }))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, limit);
}

/** Every document this reader has touched. Empty in private mode or on a corrupted value. */
export function readHistory(): ReadHistory {
  try {
    const legacy = parseLegacy(localStorage.getItem(LEGACY_READ_KEY));
    const history = parseHistory(localStorage.getItem(STORAGE_KEY));
    if (legacy.length === 0) return history;
    const merged = withLegacyReads(history, legacy);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    localStorage.removeItem(LEGACY_READ_KEY);
    return merged;
  } catch {
    return {};
  }
}

/** How far the reader got through `slug`, 0 when never opened. */
export function readProgress(slug: string): number {
  return readHistory()[slug]?.percent ?? 0;
}

/** Documents read to `READ_PERCENT` or past it. */
export function readSlugs(): Set<string> {
  return new Set(
    Object.entries(readHistory())
      .filter(([, entry]) => entry.percent >= READ_PERCENT)
      .map(([slug]) => slug),
  );
}

/** Started but unfinished documents, most recently read first. */
export function continueReading(limit = 3): StartedDocument[] {
  return unfinished(readHistory(), limit);
}

function store(history: ReadHistory) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(READ_HISTORY_EVENT));
}

export function recordProgress(slug: string, percent: number, place?: Place) {
  const next = withProgress(readHistory(), slug, percent, Date.now(), place);
  if (next) store(next);
}

/** Forget everything this reader has read (the "clear history" control). */
export function clearReadHistory() {
  try {
    localStorage.removeItem(LEGACY_READ_KEY);
  } catch {
    return;
  }
  clearPace();
  store({});
}

/** The reader's history, kept current as they read in this tab or another. Empty on
 *  the server and on first render, so markup matches before hydration. */
export function useReadHistory(): ReadHistory {
  const [history, setHistory] = useState<ReadHistory>({});
  useEffect(() => {
    const sync = () => setHistory(readHistory());
    const syncOtherTab = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) sync();
    };
    sync();
    window.addEventListener(READ_HISTORY_EVENT, sync);
    window.addEventListener("storage", syncOtherTab);
    return () => {
      window.removeEventListener(READ_HISTORY_EVENT, sync);
      window.removeEventListener("storage", syncOtherTab);
    };
  }, []);
  return history;
}

/** The documents this reader has finished, kept current like `useReadHistory`. */
export function useReadSlugs(): Set<string> {
  const history = useReadHistory();
  return useMemo(
    () => new Set(Object.keys(history).filter((slug) => history[slug].percent >= READ_PERCENT)),
    [history],
  );
}
