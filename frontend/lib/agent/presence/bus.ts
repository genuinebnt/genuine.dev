/**
 * The few things the editor, the run card and the presence layer tell each other. A save the assistant made reaches the editor
 * through the same path as a save from another device; these let the layer ask for that look at once and see what came in.
 */
export type PresenceEvent =
  /** Look now for a save of this document. */
  | { t: "check"; slug: string }
  /** The server's text is about to replace the editor's. */
  | { t: "arriving"; slug: string; by: "the assistant" | "another device"; title: string; summary: string }
  | { t: "arrived"; slug: string; by: "the assistant" | "another device" }
  /** The list of documents is about to be read again because the assistant changed it. */
  | { t: "tree" }
  /** A run's journal changed: something of it was taken back or put back from `from`. */
  | { t: "journal"; run: string; from: "banner" | "card" };

const listeners = new Set<(event: PresenceEvent) => void>();

export function onPresence(listener: (event: PresenceEvent) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function tellPresence(event: PresenceEvent) {
  [...listeners].forEach((listener) => listener(event));
}

let followed: string | null = null;

/** Marks the draft whose run the banner is following; returns what ends it. */
export function followDraft(slug: string): () => void {
  followed = slug;
  return () => {
    if (followed === slug) followed = null;
  };
}

/** Whether the banner is already saying what lands in this draft, so it needs no toast of its own. */
export const followsDraft = (slug: string) => followed === slug;
