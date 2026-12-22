/**
 * The message waiting for the run to end (AGENT-PLAN §41). It is kept in this tab's store, so a reload keeps it; not in the store
 * every tab shares, where two tabs would each send it.
 */

import type { PostAttachment } from "./composer";
import type { Background, OpenPage } from "./context";
import type { SentFile } from "./files";

/** Where a message goes in its conversation when that is not the end: after a turn, or as another version of one. */
export type Place = { after: string } | { insteadOf: string };

export type Outgoing = { text: string; context?: Background; posts?: PostAttachment[]; files?: SentFile[]; place?: Place; /** The post or series on screen. */ open?: OpenPage };

const KEY = "genuine:assistant.queued";

type Kept = { thread: string | null; message: Outgoing };

export function keepQueued(thread: string | null, message: Outgoing | null): void {
  try {
    if (message) window.sessionStorage.setItem(KEY, JSON.stringify({ thread, message } satisfies Kept));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // A full or blocked store: the message still waits on this page.
  }
}

/** What was waiting before the reload, when it belongs to `thread`. Another conversation's message is never sent to this one. */
export function queuedFor(thread: string | null): Outgoing | null {
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as Kept | null;
    if (!kept || typeof kept.message?.text !== "string") return null;
    return kept.thread === null || kept.thread === thread ? kept.message : null;
  } catch {
    return null;
  }
}
