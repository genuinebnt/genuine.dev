/**
 * Which documents this reader has finished, kept in their own browser.
 *
 * The server never learns it: the header combines this with the published slugs from
 * `/api/nav` to draw per-area progress. A document counts as read once the reader
 * scrolls through 90% of it (see `Header`).
 */

import { useEffect, useState } from "react";

const STORAGE_KEY = "folio-read";
export const READ_HISTORY_EVENT = "read-history-changed";

export function readSlugs(): Set<string> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return new Set(Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === "string") : []);
  } catch {
    // Private mode or a corrupted value: progress simply starts from nothing.
    return new Set();
  }
}

export function markRead(slug: string) {
  const slugs = readSlugs();
  if (slugs.has(slug)) return;
  slugs.add(slug);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...slugs]));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(READ_HISTORY_EVENT));
}

/** The reader's finished slugs, kept current as they finish more. Empty until mounted,
 *  so server and first client render agree. */
export function useReadSlugs(): Set<string> {
  const [read, setRead] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    const sync = () => setRead(readSlugs());
    sync();
    window.addEventListener(READ_HISTORY_EVENT, sync);
    return () => window.removeEventListener(READ_HISTORY_EVENT, sync);
  }, []);
  return read;
}
