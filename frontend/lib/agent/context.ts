/**
 * What a page hands the assistant (AGENT-PLAN §52, board "One panel that follows you"): the page registers a provider, the
 * assistant shows each thing it offers as a chip, and a chip the owner removed is not sent. Nothing is read from the page
 * except what a provider returns, and its words are read only when a message is sent.
 */
import { useSyncExternalStore } from "react";

/**
 * What goes with a message besides the owner's words. `outside` says it may hold words the owner did not write (a file, an
 * imported draft), so the run treats it as material that may be hostile and asks before it acts (docs/AGENT-THREATS.md T1).
 */
export type Background = { text: string; outside: boolean };

export type ContextItem = {
  /** Names the thing for as long as it is the same thing: removing it lasts that long and no longer. */
  id: string;
  label: string;
  /** Said on hover: what exactly goes with a message. */
  tip?: string;
  /** What the assistant is given for it, read when a message is sent. */
  text: () => string;
  /** Whether those words may be someone else's. */
  outside: () => boolean;
  /** The saved post or series this is, so the notes kept for it are recalled. */
  open?: OpenPage;
};

/** The post or series the owner has open, by slug. */
export type OpenPage = { document?: string; series?: string };

export type ContextChip = Pick<ContextItem, "id" | "label" | "tip"> & { off: boolean };

export type ContextProvider = () => ContextItem[];

const providers = new Set<ContextProvider>();
const removed = new Set<string>();
const listeners = new Set<() => void>();
const NONE: ContextChip[] = [];
let chips: ContextChip[] = NONE;

const items = () => [...providers].flatMap((provider) => provider());

const same = (a: ContextChip[], b: ContextChip[]) => a.length === b.length && a.every((chip, at) => chip.id === b[at].id && chip.label === b[at].label && chip.tip === b[at].tip && chip.off === b[at].off);

/** Reads the providers again, after what a page has to offer changed. The screen is told only when a chip differs. */
export function refreshContext(): void {
  const next = items().map(({ id, label, tip }) => ({ id, label, tip, off: removed.has(id) }));
  if (same(chips, next)) return;
  chips = next;
  listeners.forEach((listener) => listener());
}

/** Offers a page's things to the assistant until the returned function is called. */
export function provideContext(provider: ContextProvider): () => void {
  providers.add(provider);
  refreshContext();
  return () => {
    providers.delete(provider);
    // A page that is left takes its removals with it: coming back, everything is offered again.
    if (providers.size === 0) removed.clear();
    refreshContext();
  };
}

export function setContextRemoved(id: string, off: boolean): void {
  if (off) removed.add(id);
  else removed.delete(id);
  refreshContext();
}

/** Puts back every chip whose id starts with `prefix`: an ask that is about that thing asks for it again. */
export function restoreContext(prefix: string): void {
  for (const id of [...removed]) if (id.startsWith(prefix)) removed.delete(id);
  refreshContext();
}

/** One background out of several; outside words in any of them mark the whole. */
export function joined(parts: readonly (Background | undefined)[]): Background | undefined {
  const said = parts.filter((part): part is Background => part !== undefined && part.text.trim() !== "");
  return said.length ? { text: said.map((part) => part.text.trim()).join("\n\n"), outside: said.some((part) => part.outside) } : undefined;
}

/** What goes with a message from this page: everything on offer that was not removed. */
export const pageContext = (): Background | undefined =>
  joined(
    items()
      .filter((item) => !removed.has(item.id))
      .map((item) => ({ text: item.text(), outside: item.outside() })),
  );

/** The post or series on offer that was not removed: what is not sent is not looked up either. */
export function contextOpen(): OpenPage | undefined {
  return items().find((item) => item.open && !removed.has(item.id))?.open;
}

export function useContextChips(): ContextChip[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => chips,
    () => NONE,
  );
}
