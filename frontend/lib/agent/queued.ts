/**
 * The messages that have not started yet (AGENT-PLAN §41): one waiting for a free place, and one held until the run before it ends.
 * They are kept in this tab's store, so a reload keeps them; not in the store
 * every tab shares, where two tabs would each send them.
 */

import type { PostAttachment } from "./composer";
import type { Background, OpenPage } from "./context";
import type { SentFile } from "./files";

/** Where a message goes in its conversation when that is not the end: after a turn, or as another version of one. */
export type Place = { after: string } | { insteadOf: string };

export type Outgoing = { text: string; context?: Background; posts?: PostAttachment[]; files?: SentFile[]; place?: Place; /** The post or series on screen. */ open?: OpenPage };

const KEY = "genuine:assistant.queued";

type Kept = { thread: string | null; messages: Outgoing[] };

export function keepQueued(thread: string | null, messages: Outgoing[]): void {
  try {
    if (messages.length > 0) window.sessionStorage.setItem(KEY, JSON.stringify({ thread, messages } satisfies Kept));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // A full or blocked store: the messages still wait on this page.
  }
}

/** What was waiting before the reload, in the order it goes, when it belongs to `thread`. Another conversation's message is never sent to this one. */
export function queuedFor(thread: string | null): Outgoing[] {
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as Kept | null;
    if (!kept || !Array.isArray(kept.messages) || (kept.thread !== null && kept.thread !== thread)) return [];
    return kept.messages.filter((message) => typeof message?.text === "string");
  } catch {
    return [];
  }
}
