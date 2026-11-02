/**
 * Which pages' "what changed" notes this reader has seen, kept in their browser, and the
 * hooks the reading pages and the Writing archive ask. The rules are in `changes.ts`.
 */

import { useEffect, useState } from "react";
import { changedSinceRead, type ChangeEntry } from "./changes";
import { READ_HISTORY_EVENT, readHistory, type ReadEntry } from "./readHistory";

const SEEN_KEY = "folio-changes-seen";
export const CHANGES_SEEN_EVENT = "changes-seen";

function readSeen(): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter((e): e is [string, number] => typeof e[1] === "number"));
  } catch {
    return {};
  }
}

/** Records that the reader has now seen `slug`'s notes. */
export function markChangesSeen(slug: string) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify({ ...readSeen(), [slug]: Date.now() }));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(CHANGES_SEEN_EVENT));
}

/**
 * Answers "changed since this reader read it?" for any page, kept current as they read.
 * Always false on the server and the first render.
 */
export function useChangedSinceRead(): (slug: string, changedAt: string | null | undefined) => boolean {
  const [state, setState] = useState<{ history: Record<string, ReadEntry>; seen: Record<string, number> } | null>(null);
  useEffect(() => {
    const sync = () => setState({ history: readHistory(), seen: readSeen() });
    sync();
    window.addEventListener(READ_HISTORY_EVENT, sync);
    window.addEventListener(CHANGES_SEEN_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(READ_HISTORY_EVENT, sync);
      window.removeEventListener(CHANGES_SEEN_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return (slug, changedAt) => (state ? changedSinceRead(changedAt, state.history[slug], state.seen[slug]) : false);
}

/** The notes this reader hasn't seen on this page, newest first, as of opening it. */
export function unseenChanges(slug: string, changes: ChangeEntry[]): ChangeEntry[] {
  const read = readHistory()[slug];
  const seenAt = readSeen()[slug];
  return changes.filter((change) => changedSinceRead(change.at, read, seenAt));
}
