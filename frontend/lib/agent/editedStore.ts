import { useSyncExternalStore } from "react";
import { getEdited, itemKey, type Edited } from "./edited";

/**
 * What the assistant changed lately, shared by every card that shows an "edited" mark. It asks the server only while a card is
 * listening, every half minute, and at once when the owner returns to the tab or takes a change back (`refreshEdited`).
 */
const POLL_MS = 30_000;

type Snapshot = ReadonlyMap<string, Edited>;
const none: Snapshot = new Map();

let snapshot: Snapshot = none;
let timer: number | null = null;
let controller: AbortController | null = null;
const listeners = new Set<() => void>();

async function load() {
  controller?.abort();
  controller = new AbortController();
  try {
    const list = await getEdited(controller.signal);
    snapshot = new Map(list.map((item) => [itemKey(item.target_kind, item.target_id), item]));
    listeners.forEach((listener) => listener());
  } catch {
    // The marks stay as they were; a card never shows an error for a decoration.
  }
  if (listeners.size > 0) timer = window.setTimeout(() => void load(), POLL_MS);
}

function onVisible() {
  if (document.visibilityState === "visible") void load();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    void load();
    document.addEventListener("visibilitychange", onVisible);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisible);
    }
  };
}

/** What the assistant changed in this item, or null. */
export function useEdited(kind: string, id: string): Edited | null {
  const all = useSyncExternalStore(subscribe, () => snapshot, () => none);
  return all.get(itemKey(kind, id)) ?? null;
}

/** Asks again now: after a change was taken back, or a run ended. */
export function refreshEdited() {
  if (listeners.size > 0) {
    if (timer !== null) window.clearTimeout(timer);
    void load();
  }
}
