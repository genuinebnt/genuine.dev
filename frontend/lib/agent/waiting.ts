/**
 * The messages that have not started yet (AGENT-PLAN §41): one waiting for a free place, one held until the answer before it is
 * done, one in a paused conversation. The server keeps them and starts each by itself, so the page can be closed.
 */

import { ownerFetch } from "../auth/session";
import { plural } from "../plural";
import { AgentRefused, refusal, startBody, type StartRequest } from "./client";
import type { PostAttachment } from "./composer";
import type { Background, OpenPage } from "./context";
import type { SentFile } from "./files";
import type { Reply } from "./reply";
import { takeLines } from "./stream";

/** Where a message goes in its conversation when that is not the end: after a turn, or as another version of one. */
export type Place = { after: string } | { insteadOf: string };

export type Outgoing = { text: string; context?: Background; posts?: PostAttachment[]; files?: SentFile[]; place?: Place; /** The part of an earlier answer it is about. */ reply?: Reply; /** The post or series on screen. */ open?: OpenPage };

/** A waiting message as the server keeps it with its conversation. */
export type StoredWaiting = { /** The run it starts when its turn comes. */ run: string; text: string; files: SentFile[]; after: string | null; instead_of: string | null; reply_to?: Reply | null; problem: string | null };

export const outgoingOf = ({ text, files, after, instead_of, reply_to }: StoredWaiting): Outgoing => ({ text, files: files.length ? files : undefined, reply: reply_to ?? undefined, place: after ? { after } : instead_of ? { insteadOf: instead_of } : undefined });

/** Where a waiting message stands: in the line for a free place, behind something in its own conversation, or held with it. */
export type Standing = { is: "in_line"; ahead: number; working: number } | { is: "behind" } | { is: "paused" };

type Said = Standing | { is: "out" } | { is: "failed"; problem: string };

const KINDS = new Set(["in_line", "behind", "paused", "out", "failed"]);

const asSaid = (value: unknown): Said | null => (KINDS.has((value as { is?: string } | null)?.is ?? "") ? (value as Said) : null);

/** Leaves a message with the server until its turn comes. Sent once more when the first try did not arrive: it waits only once. */
export async function leaveWaiting(request: StartRequest): Promise<{ run: string; thread: string }> {
  const key = crypto.randomUUID();
  const send = () => ownerFetch("/api/admin/agent/waiting", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": key }, body: startBody(request), cache: "no-store" });
  const res = await send().catch(send);
  if (!res.ok) throw await refusal(res);
  return (await res.json()) as { run: string; thread: string };
}

/** Takes a waiting message back. False when it had started already. */
export async function takeBack(run: string): Promise<boolean> {
  const res = await ownerFetch(`/api/admin/agent/waiting/${run}`, { method: "DELETE" });
  if (res.status === 409) return false;
  if (!res.ok) throw await refusal(res);
  return true;
}

/** Waits before asking again after the connection broke; the last one repeats, since the message is safe on the server. */
const REJOIN_DELAYS_MS = [500, 2_000, 5_000];

/**
 * Tells `onStanding` where the message stands until it leaves the line: its run has begun, or it was taken back somewhere else.
 * Rejects with the server's words when it could not be started. Aborting `signal` stops listening and leaves the message waiting.
 */
export async function untilStarted(run: string, onStanding: (standing: Standing) => void, signal: AbortSignal): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const res = await ownerFetch(`/api/admin/agent/waiting/${run}/line`, { signal, cache: "no-store" });
      if (!res.ok || !res.body) throw await refusal(res);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const { values, rest } = takeLines(buffer + value);
        buffer = rest;
        for (const said of values.map(asSaid)) {
          if (!said) continue;
          attempt = 0;
          if (said.is === "out") return;
          if (said.is === "failed") throw new AgentRefused(400, said.problem);
          onStanding(said);
        }
      }
    } catch (error) {
      if (signal.aborted || (error instanceof AgentRefused && error.status < 500)) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, REJOIN_DELAYS_MS[Math.min(attempt, REJOIN_DELAYS_MS.length - 1)]));
    signal.throwIfAborted();
  }
}

/** Where a waiting message stands, in words. */
export function standingWords(standing: Standing): string {
  if (standing.is === "paused") return "This conversation is paused.";
  if (standing.is === "behind") return "Starts when what is before it is done.";
  const { ahead, working } = standing;
  if (ahead > 0) return `${plural(ahead, "message is", "messages are")} before it. It starts by itself.`;
  if (working === 0) return "Next in line. Starts in a moment.";
  return `Next in line. Starts when ${working === 1 ? "the one running" : `one of the ${working}`} finishes.`;
}
