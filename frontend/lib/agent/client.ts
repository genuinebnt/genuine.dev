import type { AgentResult } from "../actions/registry";
import { ownerFetch } from "../auth/session";
import type { ChatMode } from "./composer";
import type { Background, OpenPage } from "./context";
import type { Step } from "./reducer";
import type { Reply } from "./reply";
import type { Place } from "./waiting";
import { takeFrames } from "./stream";
import type { Finding, Frame } from "./wire";

/** The server's own words when it refused to start a run (switched off, cap reached, signed out). */
export class AgentRefused extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const headers = { "content-type": "application/json" };

/** What the server said when it refused. */
export async function refusal(res: Response): Promise<AgentRefused> {
  const body = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
  const fallback = res.status === 401 ? "Sign in again to use the assistant." : "The assistant couldn't start. Try again in a moment.";
  return new AgentRefused(res.status, body?.error ?? body?.message ?? fallback);
}

/**
 * Hands each whole frame in `res` to `take`, until the stream ends or breaks. `quiet` hears of bytes that carried no frame:
 * the blank lines a server sends so that a long wait for the model is not taken for a dead connection.
 */
async function pump(res: Response, take: (frame: Frame) => void, quiet?: () => void): Promise<void> {
  if (!res.body) return;
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    const { frames, rest } = takeFrames(buffer + value);
    buffer = rest;
    if (frames.length === 0) quiet?.();
    frames.forEach(take);
  }
}

/** The frame after which a run says nothing more. */
const endsRun = (frame: Frame) => frame.t === "finished" || frame.t === "failed";

/** Waits before reconnect `attempt` (0, 1, 2): half a second, then one, then two. */
const RECONNECT_DELAYS_MS = [500, 1_000, 2_000];

const placed = (place?: Place) => (!place ? {} : "after" in place ? { after: place.after } : { instead_of: place.insteadOf });

/** What a message starts a run with. */
export type StartRequest = { prompt: string; thread: string | null; context?: Background; open?: OpenPage; mode?: ChatMode; planFirst?: boolean; smallModel?: boolean; place?: Place; /** Ids of the files that go with it. */ files?: string[]; reply?: Reply };

export const startBody = (request: StartRequest) =>
  JSON.stringify({ prompt: request.prompt, thread: request.thread, context: request.context?.text, context_outside: request.context?.outside ?? false, open: request.open, mode: request.mode, plan_first: request.planFirst || undefined, small_model: request.smallModel || undefined, files: request.files?.length ? request.files : undefined, reply_to: request.reply, ...placed(request.place) });

/**
 * Starts a run (the next turn of `thread`, or of a new conversation) and hands each frame to `onFrame` as it arrives. The
 * start carries a request key, so one network error is retried: the server hands the retry the run the first send began
 * (or refuses it), never a second run. The run lives on the server, so when the
 * stream breaks (a phone switching apps, a network blip) this picks it up again from the frame it had reached, a few
 * times, before giving up. Aborting `signal` only stops listening: Stop is `cancelRun`. `onQuiet` hears that the server is
 * still there while it has nothing to say.
 */
export async function startRun(
  request: StartRequest & { onThread: (thread: string) => void },
  onFrame: (frame: Frame) => void,
  signal: AbortSignal,
  onQuiet?: () => void,
): Promise<void> {
  const requestKey = crypto.randomUUID();
  const sendStart = () =>
    ownerFetch("/api/admin/agent/runs", {
      method: "POST",
      headers: { ...headers, "idempotency-key": requestKey },
      body: startBody(request),
      signal,
      cache: "no-store",
    });
  const res = await sendStart().catch((error: unknown) => {
    if (signal.aborted) throw error;
    return sendStart();
  });
  if (!res.ok || !res.body) throw await refusal(res);
  const thread = res.headers.get("x-thread-id");
  if (thread) request.onThread(thread);

  await listen(res, null, onFrame, signal, onQuiet);
}

/** The stream of `run` from frame `after` on. */
const eventsOf = (run: string, after: number, signal: AbortSignal) =>
  ownerFetch(`/api/admin/agent/runs/${run}/events?after=${after}`, { headers, signal, cache: "no-store" });

/**
 * Follows a run that is already going, from its first frame: a conversation opened again after a reload, or from another
 * device. False when the server no longer has the run; its answer is then in the conversation. `past` says whether a frame
 * was sent before this browser began to listen, so what it asked for then is not done a second time.
 */
export async function followRun(run: string, onFrame: (frame: Frame, past: boolean) => void, signal: AbortSignal, onQuiet?: () => void): Promise<boolean> {
  const res = await eventsOf(run, 0, signal);
  if (res.status === 404) return false;
  if (!res.ok || !res.body) throw await refusal(res);
  let behind = Number(res.headers.get("x-frames-behind") ?? 0);
  await listen(
    res,
    run,
    (frame) => {
      onFrame(frame, behind > 0);
      behind -= 1;
    },
    signal,
    onQuiet,
  );
  return true;
}

/** Hands on every frame of a run's stream, picking it up again where it broke, until the run's last frame. */
async function listen(res: Response, known: string | null, onFrame: (frame: Frame) => void, signal: AbortSignal, onQuiet?: () => void): Promise<void> {
  let seen = 0;
  let run = known;
  let ended = false;
  const take = (frame: Frame) => {
    seen += 1;
    if (frame.t === "started") run = frame.run;
    if (endsRun(frame)) ended = true;
    onFrame(frame);
  };
  try {
    await pump(res, take, onQuiet);
  } catch (error) {
    if (signal.aborted || (!run && !ended)) throw error;
  }
  for (let attempt = 0; !ended && run && attempt < RECONNECT_DELAYS_MS.length; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, RECONNECT_DELAYS_MS[attempt]));
    if (signal.aborted) return;
    try {
      const again = await eventsOf(run, seen, signal);
      // Gone: the run ended a while ago, and its answer is in the conversation.
      if (again.status === 404) return;
      if (!again.ok) continue;
      const before = seen;
      await pump(again, take, onQuiet);
      // A stream that brought something new earns a fresh set of attempts.
      if (seen > before) attempt = -1;
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }
}

async function post(run: string, action: string, body: unknown): Promise<void> {
  const res = await ownerFetch(`/api/admin/agent/runs/${run}/${action}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) throw await refusal(res);
}

/** Whether the run itself said no (it ended, or was answered already), as opposed to the answer not having arrived. */
export const wasAnswered = (error: unknown) => error instanceof AgentRefused && (error.status === 404 || error.status === 409);

/** Sends an answer the run is waiting for, once more when it did not arrive: the run takes one answer per call, so a repeat is safe. */
async function answer(run: string, action: string, body: unknown): Promise<void> {
  try {
    await post(run, action, body);
  } catch (error) {
    if (error instanceof AgentRefused && error.status < 500) throw error;
    await new Promise((resolve) => setTimeout(resolve, RECONNECT_DELAYS_MS[0]));
    await post(run, action, body);
  }
}

/**
 * Where a new version of an answer takes over from the old one: once a step was answered, at a step that is taken again, or where
 * the answer ended badly.
 */
export type GoOnFrom = { from: "after"; call: string } | { from: "again"; call: string } | { from: "stop" };

/** Starts a new version of the answer `run` in `thread` that keeps everything up to `from`. The old one stays, as its other version. */
export const forkRun = (thread: string, run: string, from: GoOnFrom): Promise<void> => post(run, "fork", { thread, ...from });

/** What an answer that is over did, step by step, as long as its log is kept. */
export async function keptSteps(run: string): Promise<Step[]> {
  const res = await ownerFetch(`/api/admin/agent/runs/${run}/steps`, { cache: "no-store" });
  if (!res.ok) throw await refusal(res);
  return res.json();
}

/** The owner pressed Stop. */
export const cancelRun = (run: string) => post(run, "cancel", {});

/** The owner pressed Pause: what is running finishes, nothing new starts. */
export const pauseRun = (run: string) => post(run, "pause", {});

/** The owner pressed Resume on a paused run. */
export const resumeRun = (run: string) => post(run, "resume", {});

/** The owner typed another message while the run is working; the run adds it at its next step boundary. */
export const sayToRun = (run: string, text: string) => post(run, "say", { text });

/** The owner allowed or refused a call; `words` are theirs, when they edited the change before allowing it. */
export const decideCall = (run: string, call: string, approve: boolean, words?: string) => answer(run, "decision", { call, approve, ...(words === undefined ? {} : { words }) });

/** This browser's own check found a proposed change that cannot work: the assistant is told what to correct, instead of the owner refusing it. */
export const turnBack = (run: string, call: string, findings: Finding[]) => answer(run, "decision", { call, approve: false, findings });

/** This browser ran (or could not run) a tool the assistant asked for. */
export const sendToolResult = (
  run: string,
  call: string,
  result: AgentResult,
) => answer(run, "tool_result", { call, ...result, outside: result.ok && result.outside });

/** "This was wrong" on the answer of `run`, with what the owner says was wrong; `note` null takes the mark back. */
export async function flagAnswer(run: string, note: string | null): Promise<void> {
  const res = await ownerFetch(`/api/admin/agent/runs/${run}/flag`, {
    method: note === null ? "DELETE" : "PUT",
    headers,
    body: note === null ? undefined : JSON.stringify({ note }),
  });
  if (!res.ok) throw await refusal(res);
}

/** Makes the scrubbed, content-addressed copy of a finished run and returns its hash; exporting again gives the same hash. */
export async function exportRun(run: string): Promise<{ hash: string; steps: number }> {
  const res = await ownerFetch(`/api/admin/agent/runs/${run}/export`, { method: "POST", headers, cache: "no-store" });
  if (!res.ok) throw await refusal(res);
  return (await res.json()) as { hash: string; steps: number };
}

/** The two lines that put the copy `hash` in a post; the caption is the question that started the run, on one line and without quotes. */
export function traceDirective(hash: string, question: string): string {
  const caption = question.replace(/\s+/g, " ").replace(/"/g, "'").trim().slice(0, 80);
  return caption ? `:::trace ${hash} "${caption}"\n:::` : `:::trace ${hash}\n:::`;
}

/** One exported copy, as the editor's "Recorded run" picker lists it. */
export type ExportedRun = { hash: string; asked: string | null; steps: number; created_at: string };

/** The newest exported copies, newest first. */
export async function listExportedRuns(): Promise<ExportedRun[]> {
  const res = await ownerFetch("/api/admin/agent/snapshots", { headers, cache: "no-store" });
  if (!res.ok) throw await refusal(res);
  return (await res.json()) as ExportedRun[];
}
