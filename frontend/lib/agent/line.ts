import { ownerFetch } from "../auth/session";
import { plural } from "../plural";
import { AgentRefused } from "./client";
import { takeLines } from "./stream";

/** Where a waiting message stands: how many came before it, and how many requests the assistant is working on. */
export type Standing = { ahead: number; working: number };

/** Waits before joining again after the connection broke: a moment, then longer. Past these the wait is given up. */
const REJOIN_DELAYS_MS = [500, 2_000, 5_000];

const asStanding = (value: unknown): (Standing & { go: boolean }) | null => {
  const { ahead, working, go } = (value ?? {}) as Record<string, unknown>;
  return typeof ahead === "number" && typeof working === "number" ? { ahead, working, go: go === true } : null;
};

/**
 * Waits in the server's line until a message can start, telling `onStanding` where it stands. Resolves when it is this one's turn,
 * with what gives the place up: called once the message has started, so the next in line is not sent for the same place. Aborting
 * `signal` leaves the line.
 */
export async function waitForRoom(onStanding: (standing: Standing) => void, signal: AbortSignal): Promise<() => void> {
  const place = new AbortController();
  const leave = () => place.abort();
  signal.addEventListener("abort", leave, { once: true });
  for (let attempt = 0; ; attempt += 1) {
    try {
      const res = await ownerFetch("/api/admin/agent/line", { signal: place.signal, cache: "no-store" });
      if (!res.ok || !res.body) throw new AgentRefused(res.status, "The assistant is busy. Try again in a moment.");
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const { values, rest } = takeLines(buffer + value);
        buffer = rest;
        for (const standing of values.map(asStanding)) {
          if (!standing) continue;
          attempt = 0;
          if (standing.go) return leave;
          onStanding({ ahead: standing.ahead, working: standing.working });
        }
      }
    } catch (error) {
      if (signal.aborted || error instanceof AgentRefused || attempt >= REJOIN_DELAYS_MS.length) throw error;
    }
    if (attempt >= REJOIN_DELAYS_MS.length) throw new AgentRefused(503, "The server is restarting.");
    await new Promise((resolve) => setTimeout(resolve, REJOIN_DELAYS_MS[attempt]));
    signal.throwIfAborted();
  }
}

/** Where a waiting message stands, in words. */
export function standingWords({ ahead, working }: Standing): string {
  if (ahead > 0) return `${plural(ahead, "message is", "messages are")} before it. It starts by itself.`;
  if (working === 0) return "Next in line. Starts in a moment.";
  return `Next in line. Starts when ${working === 1 ? "the one running" : `one of the ${working}`} finishes.`;
}
