import { API } from "./apiBase";

/** Fence languages the sandbox can run. Mirrors `Language::from_fence_token` in backend/crates/runner. */
const RUNNABLE_FENCE_TOKENS = new Set([
  "rust", "rs", "python", "py", "python3", "javascript", "js", "node", "mjs", "go", "golang", "shell", "sh", "bash",
]);

export const isRunnableLanguage = (language: string | null | undefined): boolean =>
  RUNNABLE_FENCE_TOKENS.has((language ?? "").toLowerCase());

/** One line of the runner's response, as the API relays it. */
export type RunEvent =
  | { event: "stdout"; text: string }
  | { event: "stderr"; text: string }
  | { event: "finished"; exit_code: number | null; timed_out: boolean; output_truncated: boolean; duration_ms: number }
  | { event: "failed"; message: string };

/** The API said no before anything ran: not set up, busy, rate-limited. `message` is fit to show a reader. */
export class RunRefused extends Error {}

/** Splits a streamed NDJSON body into whole records, keeping a partial last line for the next chunk. */
export function splitRecords(buffered: string): { records: RunEvent[]; rest: string } {
  const lines = buffered.split("\n");
  const rest = lines.pop() ?? "";
  const records: RunEvent[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      records.push(JSON.parse(line) as RunEvent);
    } catch {
      // A malformed line is dropped rather than ending the run.
    }
  }
  return { records, rest };
}

/** The status line shown above a finished run's output. */
export function describeFinish(finished: Extract<RunEvent, { event: "finished" }>): { ok: boolean; text: string } {
  const seconds = (finished.duration_ms / 1000).toFixed(1);
  if (finished.timed_out) return { ok: false, text: `✗ timed out after ${seconds} s` };
  if (finished.output_truncated) return { ok: false, text: `✗ stopped: too much output · ${seconds} s` };
  if (finished.exit_code === 0) return { ok: true, text: `✓ exited 0 · ${seconds} s` };
  if (finished.exit_code === 137) return { ok: false, text: `✗ killed (out of memory?) · ${seconds} s` };
  return { ok: false, text: `✗ exited ${finished.exit_code ?? "?"} · ${seconds} s` };
}

/**
 * Runs the `block`-th runnable block of the published page `slug`, calling `onEvent` as output arrives.
 * Aborting `signal` closes the stream, which makes the runner kill the container.
 */
export async function streamRun(slug: string, block: number, onEvent: (event: RunEvent) => void, signal: AbortSignal): Promise<void> {
  const response = await fetch(`${API}/api/run`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ slug, block }),
    signal,
  });
  if (!response.ok || !response.body) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new RunRefused(body?.error ?? "The sandbox didn't answer.");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffered += decoder.decode(value, { stream: true });
    const { records, rest } = splitRecords(buffered);
    buffered = rest;
    records.forEach(onEvent);
  }
}
