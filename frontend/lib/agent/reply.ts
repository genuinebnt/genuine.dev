import { plainLine } from "./chatText";

/**
 * What a message replies to (docs/redesign/ReplyRateSearch.html): some words of an earlier answer, or the whole of one. The
 * server finds the answer by its run and says itself whether words the owner did not write may be in it.
 */
export type Reply = { /** The run that gave the answer. */ run: string; /** The words that are meant; null for the whole answer. */ quote: string | null };

/** The most the server keeps of what was selected (`reply.rs`). */
const MAX_QUOTE_CHARS = 2000;

/** A reply to the words of `run` that were selected, or null when only space was. */
export function replyTo(run: string, selected: string): Reply | null {
  const quote = selected.trim().slice(0, MAX_QUOTE_CHARS);
  return quote ? { run, quote } : null;
}

type Said = { role: string; view?: { runId?: string; text: string } };

/** What is replied to as one line: the words, or how that answer starts when it is on screen. */
export function replyLine(reply: Reply, turns: readonly Said[]): string {
  if (reply.quote) return reply.quote.replace(/\s+/g, " ");
  const answer = turns.find((turn) => turn.view?.runId === reply.run)?.view?.text;
  return (answer && plainLine(answer)) || "An earlier answer";
}
