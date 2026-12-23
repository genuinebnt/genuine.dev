import { useSyncExternalStore } from "react";
import { getEdited, itemKey, type Edited } from "./edited";
import { createListeners } from "../listeners";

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
const listeners = createListeners({
  start() {
    void load();
    document.addEventListener("visibilitychange", onVisible);
  },
  stop() {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    controller?.abort();
    document.removeEventListener("visibilitychange", onVisible);
  },
});

async function load() {
  controller?.abort();
  controller = new AbortController();
  try {
    const list = await getEdited(controller.signal);
    snapshot = new Map(list.map((item) => [itemKey(item.target_kind, item.target_id), item]));
    listeners.tell();
  } catch {
    // The marks stay as they were; a card never shows an error for a decoration.
  }
  if (listeners.watched) timer = window.setTimeout(() => void load(), POLL_MS);
}

function onVisible() {
  if (document.visibilityState === "visible") void load();
}

/** What the assistant changed in this item, or null. */
export function useEdited(kind: string, id: string): Edited | null {
  const all = useSyncExternalStore(listeners.subscribe, () => snapshot, () => none);
  return all.get(itemKey(kind, id)) ?? null;
}

/** Asks again now: after a change was taken back, or a run ended. */
export function refreshEdited() {
  if (listeners.watched) {
    if (timer !== null) window.clearTimeout(timer);
    void load();
  }
}
