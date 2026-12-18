import { API } from "../api";
import { getToken } from "../auth/session";
import { takeFrames } from "./stream";
import type { Frame } from "./wire";

/** The server's own words when it refused to start a run (switched off, cap reached, signed out). */
export class AgentRefused extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function headers(): Record<string, string> {
  return { "content-type": "application/json", authorization: `Bearer ${getToken() ?? ""}` };
}

async function refusal(res: Response): Promise<AgentRefused> {
  const body = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
  const fallback = res.status === 401 ? "Sign in again to use the assistant." : "The assistant couldn't start. Try again in a moment.";
  return new AgentRefused(res.status, body?.error ?? body?.message ?? fallback);
}

/**
 * Starts a run (the next turn of `thread`, or of a new conversation) and hands each frame to `onFrame` as it arrives. Not retried on a network error: a second send would be a
 * second run. Aborting `signal` closes the stream, which tells the server to stop the run.
 */
export async function startRun(
  request: { prompt: string; thread: string | null; onThread: (thread: string) => void },
  onFrame: (frame: Frame) => void,
  signal: AbortSignal,
): Promise<void> {
  const res = await fetch(`${API}/api/admin/agent/runs`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ prompt: request.prompt, thread: request.thread }),
    signal,
    cache: "no-store",
  });
  if (!res.ok || !res.body) throw await refusal(res);
  const thread = res.headers.get("x-thread-id");
  if (thread) request.onThread(thread);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const { frames, rest } = takeFrames(buffer + value);
    buffer = rest;
    frames.forEach(onFrame);
  }
}

async function post(run: string, action: string, body: unknown): Promise<void> {
  const res = await fetch(`${API}/api/admin/agent/runs/${run}/${action}`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) throw await refusal(res);
}

/** The owner pressed Stop. */
export const cancelRun = (run: string) => post(run, "cancel", {});

/** The owner allowed or refused a call. */
export const decideCall = (run: string, call: string, approve: boolean) => post(run, "decision", { call, approve });

/** This browser ran (or could not run) a tool the assistant asked for. */
export const sendToolResult = (
  run: string,
  call: string,
  result: { ok: true; content: unknown } | { ok: false; message: string },
) => post(run, "tool_result", { call, ...result });
