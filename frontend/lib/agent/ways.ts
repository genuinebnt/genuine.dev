import { ownerFetch } from "../auth/session";
import { diffWords } from "../editor/wordDiff";
import { refusal } from "./client";
import type { StoredTurn } from "./threads";

/** One way a conversation went from a question that was asked more than once: that question and all that followed, oldest first. */
export type Way = { run_id: string; turns: StoredTurn[] };

/** Every way the conversation went at the turn answered in `run`, the oldest first. */
export async function getWays(thread: string, run: string, signal?: AbortSignal): Promise<Way[]> {
  const res = await ownerFetch(`/api/admin/agent/threads/${thread}/ways/${run}`, { cache: "no-store", signal });
  if (!res.ok) throw await refusal(res);
  return (await res.json()) as Way[];
}

/** The two that are compared first: the one that is open and the one asked just before it, or after it when it was the first. */
export function firstPair(ways: Way[], open: string): [string, string] {
  const at = Math.max(0, ways.findIndex((way) => way.run_id === open));
  const left = Math.max(0, at === 0 ? 0 : at - 1);
  return [ways[left].run_id, ways[Math.min(left + 1, ways.length - 1)].run_id];
}

/** Changed words with no more than this between them are marked as one stretch, so a line is not a row of specks. */
const JOINED_OVER = 4;

/** Where `text` says something `other` does not, as stretches of `text`. */
export function wordsOnlyIn(text: string, other: string): [from: number, to: number][] {
  const stretches: [number, number][] = [];
  let at = 0;
  for (const { op, text: part } of diffWords(other, text)) {
    if (op === "del") continue;
    if (op === "ins" && part.trim()) {
      const from = at + part.length - part.trimStart().length;
      const to = at + part.trimEnd().length;
      const last = stretches.at(-1);
      if (last && from - last[1] <= JOINED_OVER) last[1] = to;
      else stretches.push([from, to]);
    }
    at += part.length;
  }
  return stretches;
}
