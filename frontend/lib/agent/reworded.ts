import { useSyncExternalStore } from "react";
import type { ToolCall } from "./wire";

/** The argument that holds the words a tool would write, for the tools whose card offers Edit. The server's copy is `reworded.rs`. */
const WORDS: Record<string, string> = { "docs.replace_text": "replacement", "docs.append_text": "markdown" };

/** The words `call` would write, when the owner may change them before allowing it. */
export function wordsOf(call: ToolCall): string | null {
  const words = (call.args as Record<string, unknown> | null)?.[WORDS[call.tool] ?? ""];
  return typeof words === "string" && words.trim() !== "" ? words : null;
}

/** `call` as it would run with the owner's words in place of the assistant's. */
export const withWords = (call: ToolCall, words: string): ToolCall => ({ ...call, args: { ...(call.args as object), [WORDS[call.tool]]: words } });

/**
 * What the owner has typed on the cards that wait, for the cards and for "Accept all", which must send the same words. It outlives
 * the card: an answer that did not arrive brings the card back, and the typed words with it.
 */
const typed = new Map<string, string>();
const listeners = new Set<() => void>();
let version = 0;
// A call's id is only unique within its run.
const nameOf = (call: ToolCall) => JSON.stringify([call.id, call.args]);

/** Keeps `words` as what the owner has typed for `call`; `null` goes back to the assistant's. */
export function typeWords(call: ToolCall, words: string | null) {
  if (words === null) typed.delete(nameOf(call));
  else typed.set(nameOf(call), words);
  version += 1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export type Reworded = {
  /** What the owner has typed, `null` while the words are the assistant's and no field is open. */
  draft: string | null;
  /** What accepting sends: the owner's words, `undefined` while they are the assistant's. */
  words: string | undefined;
  /** The change as it would run. */
  call: ToolCall;
  /** Nothing is left to write, so it cannot be accepted. */
  empty: boolean;
};

/** A waiting change with what the owner has typed for it so far. */
export function reworded(call: ToolCall): Reworded {
  const draft = typed.get(nameOf(call)) ?? null;
  const words = draft === null || draft === wordsOf(call) ? undefined : draft;
  return { draft, words, call: words === undefined ? call : withWords(call, words), empty: draft !== null && draft.trim() === "" };
}

/** `reworded`, for a component that shows it: it draws again when the owner types. */
export function useReworded(): (call: ToolCall) => Reworded {
  useSyncExternalStore(subscribe, () => version, () => 0);
  return reworded;
}
