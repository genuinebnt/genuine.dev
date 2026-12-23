import { useSyncExternalStore } from "react";
import { showUndoToast } from "../toast";

/**
 * Which of the assistant's cards the owner has closed or opened again, by name. Closing is only about what is on screen: it answers
 * nothing, so a change that waits for a yes still waits, here and in the waiting list. Kept in the browser, so a card closed today
 * is not back after a reload.
 */
export type Standing = "closed" | "open";

const KEY = "assistant-closed-cards";
/** Older ones are forgotten: a card that old is far up in its conversation. */
const KEPT = 200;

let cards: ReadonlyMap<string, Standing> | null = null;
const listeners = new Set<() => void>();
const NONE: ReadonlyMap<string, Standing> = new Map();

function read(): ReadonlyMap<string, Standing> {
  if (cards) return cards;
  try {
    cards = new Map(JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as [string, Standing][]);
  } catch {
    cards = NONE;
  }
  return cards;
}

function put(name: string, standing: Standing | undefined) {
  const next = new Map(read());
  // Taken out first, so the newest stand last.
  next.delete(name);
  if (standing) next.set(name, standing);
  const kept = [...next].slice(-KEPT);
  cards = new Map(kept);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // No room or no storage: it stays closed for as long as the page is open.
  }
  listeners.forEach((listener) => listener());
}

/** Closes a card and offers Undo, which puts it back as it stood. */
export function closeCard(name: string) {
  const before = read().get(name);
  put(name, "closed");
  showUndoToast("Closed", () => put(name, before));
}

export const reopenCard = (name: string) => put(name, "open");

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Where each named card stands; one that is not in it was never touched. */
export const useClosedCards = () => useSyncExternalStore(subscribe, read, () => NONE);

/** Forgets what was read, for a test that starts over. */
export function forgetClosedCards() {
  cards = null;
}
