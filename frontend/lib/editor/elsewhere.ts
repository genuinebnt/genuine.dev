/**
 * Same post open somewhere else (M356): what the editor tells the author when the server holds a
 * save the editor never saw.
 */
import { ago } from "./saveState";

/** What another device's save looks like to this editor: its version and when it was made (Unix seconds). */
export type SavedElsewhere = {
  version: string;
  savedAt: number;
  /** Whose save it was, once the editor has looked: the editor tried to take it in and could not without choosing for the owner. */
  by?: "the assistant" | "another device";
};

/** The banner's sentence, e.g. "Edited on another device 2 min ago." */
export function elsewhereSentence(elsewhere: SavedElsewhere, now: number): string {
  const when = ago(now - elsewhere.savedAt * 1000);
  if (elsewhere.by === "the assistant") return `You and the assistant changed the same paragraph (${when}). Nothing was overwritten.`;
  return `Edited on another device ${when}.`;
}

/**
 * Whether the server's state is one this editor has not seen: its version differs from the one the
 * editor holds, which is the last it loaded or saved itself.
 */
export function isSavedElsewhere(held: string | null, server: string): boolean {
  return held !== null && held !== server;
}
